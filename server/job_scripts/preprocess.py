import rasterio
from rasterio.transform import from_origin
import json
import pandas as pd
import os
from pyproj import Transformer, CRS
import numpy as np
from scipy.ndimage import rotate
from scipy.ndimage import affine_transform
from skimage import transform, io
import matplotlib.pyplot as plt
from pyproj import Proj, transform
import math
import elevation
import requests
import ipywidgets as widgets
from shapely.geometry import Polygon
import shapely.wkt
from shapely.geometry import shape, mapping, box
import time
import geopandas as gpd
import rasterio.mask
from rasterio.features import rasterize
from shapely.geometry import Point
import cv2
import os
import argparse
import pathlib

parser = argparse.ArgumentParser()
parser.add_argument("--csv", type=str, required=True, help="csv file to be read")
parser.add_argument(
    "--inputdir",
    type=str,
    required=True,
    help="Path to Directory that contains input imanges",
)
parser.add_argument(
    "--outputdir",
    type=str,
    required=True,
    help="Path to Directory that new images will be placed in",
)
parser.add_argument(
    "--shapefile", type=str, required=True, help="Path to shapefile of plots"
)

args = parser.parse_args()


def rotated_image_dimensions(width, height, angle_degrees):
    angle_radians = math.radians(angle_degrees)

    # Calculate the absolute values of the sine and cosine of the rotation angle
    cos_angle = abs(math.cos(angle_radians))
    sin_angle = abs(math.sin(angle_radians))

    # Calculate the new width and height of the rotated image
    new_width = int((height * sin_angle) + (width * cos_angle))
    new_height = int((height * cos_angle) + (width * sin_angle))

    return new_width, new_height


# Function to transform coordinates from EPSG:4326 to EPSG:32617
def transform_coordinates(lat, lon):
    transformer = Transformer.from_crs(
        CRS.from_epsg(4326), CRS.from_epsg(32617), always_xy=True
    )
    return transformer.transform(lon, lat)


# Rotate image data
def rotate_image(data, kappa):
    return rotate(data, angle=kappa, reshape=True, mode="constant", axes=(1, 2), cval=0)


def get_elevation(latitude, longitude):
    url = (
        f"https://api.open-elevation.com/api/v1/lookup?locations={latitude},{longitude}"
    )

    try:
        response = requests.get(url)

        # Check if the request was successful
        if response.status_code == 200:
            # Parse the JSON response
            data = response.json()

            # Check if the response contains elevation data
            if "results" in data and len(data["results"]) > 0:
                # Extract the elevation value
                elevation = data["results"][0]["elevation"]

                return elevation
            else:
                print("No elevation data found.")
        else:
            print("Request failed.")
    except requests.exceptions.RequestException as e:
        print(f"An error occurred: {e}")


def get_adjusted_coordinates(
    center_lat, center_lon, altitude, omega_deg, phi_deg, kappa_deg, width, height
):
    # Convert angles from degrees to radians
    omega = np.radians(omega_deg)  # Roll
    phi = np.radians(phi_deg)  # Pitch
    kappa = np.radians(kappa_deg)  # Yaw

    R_x = np.array(
        [
            [1, 0, 0],
            [0, np.cos(omega), -np.sin(omega)],
            [0, np.sin(omega), np.cos(omega)],
        ]
    )
    R_y = np.array(
        [[np.cos(phi), 0, np.sin(phi)], [0, 1, 0], [-np.sin(phi), 0, np.cos(phi)]]
    )
    R_z = np.array(
        [
            [np.cos(kappa), -np.sin(kappa), 0],
            [np.sin(kappa), np.cos(kappa), 0],
            [0, 0, 1],
        ]
    )

    R = R_z @ R_y @ R_x

    # Camera intrinsic parameters
    focal_length = 32.8  # in mm
    sensor_width_mm = 35.0
    sensor_height_mm = 23.3

    sensor_diagonal = math.sqrt(sensor_width_mm**2 + sensor_height_mm**2)

    fov = 2 * np.arctan(sensor_diagonal / (2 * focal_length))
    sx = focal_length * (width / 2) / np.tan(math.radians(fov / 2))
    sy = focal_length * (height / 2) / np.tan(math.radians(fov / 2))
    cx = width / 2
    cy = height / 2

    K = np.array([[sx, 0, cx], [0, sy, cy], [0, 0, 1]])

    Z_transformed = R @ np.array([0, 0, 1])

    elev_hyp = altitude / Z_transformed[2]

    p_prime = R @ np.array([0, 0, elev_hyp])

    transformer = Transformer.from_crs("EPSG:4326", "EPSG:32617", always_xy=True)
    center_x, center_y = transformer.transform(center_lon, center_lat)

    t = np.array([[center_x], [center_y], [altitude]])

    R_t = np.concatenate((R, t), axis=1)
    M = np.dot(K, R_t)

    real_loc = np.array([[center_x], [center_y], [-altitude]])
    transformed_loc = np.dot(np.linalg.pinv(M), real_loc)

    adjusted_lon = center_x + transformed_loc[0]
    adjusted_lat = center_y + transformed_loc[1]

    return adjusted_lon, adjusted_lat


# TODO Figure out if these can be read from somewhere
# Camera parameters
focal_length = 32.8
sensor_width_mm = 35.9
sensor_height_mm = 24.0
crs = {"init": "epsg:32617"}

# Boundary
boundary = [
    [271791.538, 4414885.717],
    [271801.427, 4414976.438],
    [271955.9406, 4414974.8001],
    [271945.6159, 4414884.4927],
]

polygon = Polygon(boundary)

# csv_file = '/home/lieber.31/data-preprocessing/OUTPUT/23_06JUN12_WesternLuke_Sony172 Flight 01 geotags.csv'
csv_file = args.csv
df = pd.read_csv(csv_file)

omega_list = []
count = 0

start_time = time.time()

for filename in os.scandir(args.inputdir):
    filename = filename.name
    input_filename = f"{args.inputdir}/{filename}"
    output_filename = f"{args.outputdir}/{filename}"

    if ".JPG" in input_filename:
        with rasterio.open(input_filename) as dataset:
            img_width, img_height = dataset.width, dataset.height

            file_row = df[df[df.columns[0]] == filename].iloc[0]

            center_lat = file_row[df.columns[1]]
            center_lon = file_row[df.columns[2]]
            altitude = file_row[df.columns[3]]
            omega = file_row[df.columns[4]]
            phi = file_row[df.columns[5]]
            kappa = file_row[df.columns[6]]

            # check center_lon and center_lat are in boundary
            transformer = Transformer.from_crs(
                "EPSG:4326", "EPSG:32617", always_xy=True
            )
            tmp_center_x, tmp_center_y = transformer.transform(center_lon, center_lat)
            point = shapely.Point(tmp_center_x, tmp_center_y)

            is_inside = point.within(polygon)

            if is_inside:

                # If get_elevation does not work because of server error, then use below one
                if tmp_center_x <= 271880.9229:
                    ground_elevation = 330.0  # corn
                else:
                    ground_elevation = 331.0  # soy

                # Convert ellipsodial height into orthometric height
                # orthometric height = ellipsodial height - geoid height (geoid height is usually negative)
                # orthometric height - ground level altitude

                # ground_elevation = get_elevation(center_lat, center_lon)
                altitude_meters = (altitude + 34.0) - ground_elevation - 4.0

                # Pixel size in meters
                pixel_size_x_meters = (sensor_width_mm) / img_width
                pixel_size_y_meters = (sensor_height_mm) / img_height

                # GSD values
                gsd_x = gsd_y = ((pixel_size_x_meters + pixel_size_y_meters) / 2) * (
                    (altitude_meters) / (focal_length)
                )

                if kappa < 0:
                    center_x, center_y = get_adjusted_coordinates(
                        center_lat,
                        center_lon,
                        -altitude_meters,
                        omega,
                        phi,
                        90 + kappa,
                        img_width,
                        img_height,
                    )
                    center_y += 1.0
                else:
                    center_x, center_y = get_adjusted_coordinates(
                        center_lat,
                        center_lon,
                        -altitude_meters,
                        omega,
                        phi,
                        -90 + kappa,
                        img_width,
                        img_height,
                    )
                    center_y -= 1.0

                # Rotate the image data
                data = dataset.read()
                rotated_data = rotate_image(data, kappa)

                # Calculate upper left corner coordinates for rotated image
                rotated_width, rotated_height = rotated_image_dimensions(
                    img_width, img_height, kappa
                )

                # Calculate the physical size of the rotated image in meters
                physical_width_m = rotated_width * gsd_x
                physical_height_m = rotated_height * gsd_y

                # Adjust center coordinates to upper left coordinates for the rotated image
                upper_left_x = center_x - (physical_width_m / 2)
                upper_left_y = center_y + (physical_height_m / 2)

                # Define the transformation for the rotated image using the adjusted upper left coordinates
                transform = from_origin(upper_left_x, upper_left_y, gsd_x, gsd_y)

                # Write rotated data to the output GeoTIFF file
                with rasterio.open(
                    output_filename,
                    "w",
                    driver="GTiff",
                    height=rotated_height,
                    width=rotated_width,
                    count=rotated_data.shape[0],
                    dtype=rotated_data.dtype,
                    crs=crs,
                    transform=transform,
                ) as out_dataset:
                    out_dataset.write(rotated_data)
                count += 1

                omega_list.append((output_filename, omega))

                print(f"Processed: {input_filename}")


end_time = time.time()

print(count)
print("time consumed: " + str(end_time - start_time))


def calculate_distance(point1, point2):
    """Calculate the distance in meters between two points."""
    return Point(point1).distance(Point(point2))


def intersects(feature, raster_bounds):
    feature_geom = shape(feature["geometry"])
    raster_geom = box(*raster_bounds)
    return raster_geom.contains(feature_geom) or raster_geom.intersects(feature_geom)


def check_black_coverage(out_image, plot_mask, nodata_value=255):
    """Check if the coverage of black and white pixels is over 10% within the plot."""
    valid_pixels = (out_image != nodata_value) & plot_mask
    black_pixels = np.sum((out_image == 0) & valid_pixels)
    white_pixels = np.sum((out_image == 255) & valid_pixels)
    total_valid_pixels = np.sum(valid_pixels)

    if total_valid_pixels > 0:
        black_percentage = ((black_pixels + white_pixels) / total_valid_pixels) * 100
    else:
        black_percentage = -1

    return black_percentage > 0.1 or black_percentage == -1


def create_plot_mask(plot_geometry, out_transform, out_shape):
    """Rasterize the plot's geometry to create a mask within the cropped image."""
    return rasterize(
        [(plot_geometry, 1)],
        out_shape=out_shape,
        transform=out_transform,
        fill=0,
        all_touched=True,
    )


def add_custom_metadata(input_path, output_path, metadata):
    with rasterio.open(input_path, "r+") as dataset:
        dataset.update_tags(**metadata)


def extract_plot_tiles(shapefile_path, output_path, sorted_raster_files, crop):
    shpfile = gpd.read_file(shapefile_path)
    shpfile = shpfile.to_crs("EPSG:32617")

    processed_plots = set()

    processed_plots_info = {}

    updated = 0

    for raster_file in sorted_raster_files:
        raster_basename = raster_file.split("/")[-1].split("_")[4]
        with rasterio.open(raster_file) as src:
            raster_center = [
                (src.bounds.left + src.bounds.right) / 2,
                (src.bounds.bottom + src.bounds.top) / 2,
            ]

            for index, row in shpfile.iterrows():
                plot_no = row["Plot_No"]

                plot_center = row["geometry"].centroid.coords[
                    0
                ]  # Get the centroid of the plot
                distance_to_image_center = calculate_distance(
                    plot_center, raster_center
                )

                if plot_no in processed_plots_info:
                    if (
                        distance_to_image_center
                        > processed_plots_info[plot_no]["distance"]
                    ):
                        continue

                if intersects(row, src.bounds):
                    shapes = [mapping(row["geometry"])]
                    out_image, out_transform = rasterio.mask.mask(
                        src, shapes, crop=True, all_touched=True, nodata=255
                    )
                    out_shape = out_image.shape[1:]  # (Height, Width)
                    plot_geometry = shape(row["geometry"])
                    plot_mask = create_plot_mask(
                        plot_geometry, out_transform, out_shape
                    )
                    print(
                        "plot no: "
                        + str(plot_no)
                        + ", image number = "
                        + str(raster_basename)
                    )
                    # print(distance_to_image_center)
                    if not check_black_coverage(out_image, plot_mask):
                        out_meta = src.meta.copy()
                        out_meta.update(
                            {
                                "driver": "GTiff",
                                "height": out_shape[0],
                                "width": out_shape[1],
                                "transform": out_transform,
                            }
                        )

                        date = "20230612"
                        location = "western"
                        sensor = "sony"

                        output_filename = f"{output_path}{date}_{location}_{crop}_{plot_no}_{sensor}.tif"
                        with rasterio.open(output_filename, "w", **out_meta) as dest:
                            dest.write(out_image)

                        metadata = {
                            "DATE": date,
                            "LOCATION": location,
                            "CROP": crop,
                            "PLOT NO": str(plot_no),
                            "SENSOR": sensor,
                        }

                        add_custom_metadata(output_filename, output_filename, metadata)

                        processed_plots.add(plot_no)
                        processed_plots_info[plot_no] = {
                            "distance": distance_to_image_center,
                            "raster_file": output_filename,
                        }

                        print(f"Processed {plot_no} for {raster_basename}")


start_time = time.time()

sorted_raster_files = [item[0] for item in sorted(omega_list, key=lambda x: abs(x[1]))]

# shapefile_path_soy = 'western_soy/western_soy.shp'
# shapefile_path_corn = 'western_corn/western_corn.shp'

shapefile_path = args.shapefile
# output_path = '/home/lieber.31/data-preprocessing/OUTPUT/_sony_plottile/'
output_path = args.outputdir

pathlib.Path(output_path).mkdir(parents=True, exist_ok=True)


extract_plot_tiles(shapefile_path, output_path, sorted_raster_files, "soy")
# extract_plot_tiles(shapefile_path_corn, output_path, sorted_raster_files, 'corn')

end_time = time.time()

print("time consumed: " + str(end_time - start_time))

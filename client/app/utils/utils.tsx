import axios from "axios";
import { useEffect } from "react";
import { useCookies } from "react-cookie";
const baseURL = "https://127.0.0.1:11111";
const sam3InferenceURL = "https://sam3-sailab.nrp-nautilus.io"

export function getBaseURL() {
  return baseURL;
}

export function getC(cookiesH: string | null | undefined) {
  if (!cookiesH || typeof cookiesH !== "string") {
    return null;
  }

  const cookies = cookiesH.split(";");
  for (const cookie of cookies) {
    const [cookieName, cookieValue] = cookie.trim().split("=");
    if (cookieName === "X-Tapis-Token") {
      console.log(cookieName);
      let jwt = decodeURIComponent(cookieValue);
      return jwt;
    } else if (cookieName === "token") {
      return decodeURIComponent(cookieValue); // Return decoded value
    } else if (cookieName === "tapis-token") {
      console.log(cookieName);
      let jwt = JSON.parse(decodeURIComponent(cookieValue))["access_token"];
      return jwt;
    }
  }
  return null;
}

export function formatNumberByThousand(numberString: string): string {
  const number = parseInt(numberString);
  const formatter = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  });
  return formatter.format(number);
}

export function fetchAndReturnData(url: string, cookie: string | null) {
  return axios
    .get(baseURL + url, {
      headers: {
        "Tapis-Token": cookie ?? "",
      },
    })
    .then((res) => {
      return res.data;
    });
}

export function fetchAndSetData(url: string, setData: any, cookie: string | null) {
  useEffect(() => {
    axios
      .get(baseURL + url, {
        headers: {
          "Content-Type": "multipart/form-data",
          "Tapis-Token": cookie ?? "",
        },
      })
      .then((res) => {
        setData(res.data);
      });
  }, []);
}

export const getImage = async (filePath: string, pipeid: string, system: string, cookie: any) => {
  const res: Blob = await fetchFile(
    `/get_img/${pipeid}/${system}?imgURL=${encodeURIComponent(filePath)}`,
    cookie["tapis-token"]["access_token"]
  );
  return URL.createObjectURL(res);
};

/**
 * Batch-fetch multiple images in a single round-trip.
 * Returns a Map<filePath, objectURL> for every successfully fetched image.
 * The caller is responsible for revoking the object URLs when done.
 */
export const getImages = async (
  filePaths: string[],
  pipeid: string,
  system: string,
  cookie: any
): Promise<Map<string, string>> => {
  type BatchItem = { path: string; data?: string; mime?: string; error?: string };

  const res = await axios.post<{ images: BatchItem[] }>(
    `${baseURL}/get_imgs_batch/${pipeid}/${system}`,
    { files: filePaths },
    { headers: { "Tapis-Token": cookie["tapis-token"]["access_token"] } }
  );

  const urlMap = new Map<string, string>();
  for (const item of res.data.images) {
    if (item.error || !item.data || !item.mime) continue;
    const byteChars = atob(item.data);
    const byteArr = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteArr[i] = byteChars.charCodeAt(i);
    }
    const blob = new Blob([byteArr], { type: item.mime });
    urlMap.set(item.path, URL.createObjectURL(blob));
  }
  return urlMap;
};

export async function fetchFile(url: string, cookie: string | null) {
  const res = await fetch(baseURL + url, {
    headers: {
      "Tapis-Token": cookie ?? "",
    },
  });
  if (!res.ok) {
    throw new Error("Failed to load file");
  }
  const blob = await res.blob();
  return blob;
}

export function SubmitData(url: string, data: any, cookie: string | null) {
  return axios.post(baseURL + url, data, {
    headers: {
      "Tapis-Token": cookie ?? "",
    },
  });
}

export function SubmitFile(url: string, files: any, cookie: string | null) {
  const formData = new FormData();
  files.forEach((file: any) => {
    formData.append("file", file);
  });
  axios.post(baseURL + "/api/uploads/" + url, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
      "Tapis-Token": cookie ?? "",
    },
  });
}

export function saveFile(url: string, file: string, cookie: string | null) {
  const formData = new FormData();
  formData.append("file", file);
  axios.post(baseURL + url, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
      "Tapis-Token": cookie ?? "",
    },
  });
}

export function ImageURL(pipeId: string, url: string): string {
  return baseURL + "/api/" + pipeId + "/img/" + url;
}

export function downloadDataURL(pipeId: string) {
  return baseURL + "/download_model/" + pipeId;
}

export function cancelCurrentJob(pipeId: string, cookie: string | null) {
  console.log("Cancel current job");
  return axios.get(baseURL + "/cancel-job/" + pipeId, {
    headers: {
      "Tapis-Token": cookie ?? "",
    },
  });
}

export function getImg(url: string, cookie: string | null) {
  return axios
    .get(baseURL + url, {
      headers: {
        "Content-Type": "multipart/form-data",
        "Tapis-Token": cookie ?? "",
      },
      responseType: "blob",
    })
    .then((res) => {
      const url = window.URL.createObjectURL(new Blob([res.data]));
      return url;
    });
}

// export function downloadData(pipeId: string, fileType: string) {
//     /*
//     FileType is either pre_dataset, labeled_dataset, inf_result,or trained_model
//     */
//     return axios.get(baseURL + "/api/pipeline/" + pipeId + "/download", {
//         headers: {
//             'fileType': fileType,
//             'responseType': 'blob'
//         }
//     }).then((res) => {
//         const filename = pipeId + "_" + fileType + ".zip";

//         // Create a URL from the blob
//         const url = window.URL.createObjectURL(new Blob([res.data]));

//         // Create a link and trigger the download
//         const link = document.createElement('a');
//         link.href = url;
//         link.setAttribute('download', filename); // Set the file name for download
//         document.body.appendChild(link);
//         link.click();

//         // Clean up and revoke the URL
//         document.body.removeChild(link);
//         window.URL.revokeObjectURL(url);
//     }).catch((error) => {
//         console.error(error);
//     }
//     );
// }

export async function downloadFileWithToken(
  url: string,
  token: string,
  filename: string,
) {
  const res = await axios.get(baseURL + url, {
    headers: {
      "Tapis-Token": token,
    },
    responseType: "blob",
  });
  const blob = res.data;
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(downloadUrl);
}

export const getFile = async (filePath: string, pipeid: string, system: string, cookie: any) => {
  return await fetchFile(
    `/get_file/${pipeid}/${system}?filePath=${encodeURIComponent(
      filePath
    )}`,
    cookie["tapis-token"]["access_token"]
  );
};

export const allowed_systems = ["pitzer-tapis", "expanse-tapis", "ascend-tapis", "cardinal-tapis", "ascend-static"];
export const DEFAULT_SYSTEM = "ascend-static";
//////// SAM3 Inference

export function sam3Predictions(url: string, data: any, token: string) {

  return axios.post(sam3InferenceURL + url, data, {
    headers: {
      "Content-Type": "application/json",
      "token": token,
    },
  });
}

/////////////////////////

//// 

export enum JobStatus {
  PENDING = "PENDING",
  PROCESSING_INPUTS = "PROCESSING_INPUTS",
  STAGING_INPUTS = "STAGING_INPUTS",
  STAGING_JOB = "STAGING_JOB",
  SUBMITTING_JOB = "SUBMITTING_JOB",
  QUEUED = "QUEUED",
  RUNNING = "RUNNING",
  ARCHIVING = "ARCHIVING",
  BLOCKED = "BLOCKED",
  PAUSED = "PAUSED",
  FINISHED = "FINISHED",
  CANCELLED = "CANCELLED",
  FAILED = "FAILED",
}

export const JobStatusDescriptions: Record<JobStatus, string> = {
  [JobStatus.PENDING]: "Job processing beginning",
  [JobStatus.PROCESSING_INPUTS]: "Identifying input files for staging",
  [JobStatus.STAGING_INPUTS]: "Transferring job input data to execution system",
  [JobStatus.STAGING_JOB]: "Staging runtime assets to execution system",
  [JobStatus.SUBMITTING_JOB]: "Submitting job to execution system",
  [JobStatus.QUEUED]: "Job queued to execution system queue (when jobType is BATCH)",
  [JobStatus.RUNNING]: "Job running on execution system",
  [JobStatus.ARCHIVING]: "Transferring job output to archive system",
  [JobStatus.BLOCKED]: "Job blocked",
  [JobStatus.PAUSED]: "Job processing suspended",
  [JobStatus.FINISHED]: "Job completed successfully",
  [JobStatus.CANCELLED]: "Job execution cancelled",
  [JobStatus.FAILED]: "Job failed",
};

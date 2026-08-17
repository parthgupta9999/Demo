import sqlite3
import os
import re
import requests
import json
from psycopg2 import pool, OperationalError
import time
import logging

logger = logging.getLogger(__name__)


# Database configuration - use real environment variables for Docker deployment
# Docker usage: docker run -e DB_HOST=host -e DB_PORT=5432 -e DB_NAME=db -e DB_USER=user -e DB_PASSWORD=pass
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT_STR = os.getenv("DB_PORT", "5432")
DB_NAME = os.getenv("DB_NAME", "harvest")
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD", "password")

# Warn if using defaults (should be configured for production/Docker)
_using_defaults = any([
    DB_HOST == "localhost",
    DB_PORT_STR == "5432", 
    DB_NAME == "harvest",
    DB_USER == "postgres",
    DB_PASSWORD == "password"
])

if _using_defaults:
    logger.warning(
        "Using default database credentials. "
        "For Docker/production, set environment variables: "
        "DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD"
    )

DB_PORT = int(DB_PORT_STR)
DB_POOL_MIN = int(os.getenv("DB_POOL_MIN", "2"))
DB_POOL_MAX = int(os.getenv("DB_POOL_MAX", "20"))

logger.info("DB target: %s:%s/%s (pool %d–%d)", DB_HOST, DB_PORT, DB_NAME, DB_POOL_MIN, DB_POOL_MAX)

# Global connection pool - old-harvest pattern
print("connecting to database")
connection_pool = pool.ThreadedConnectionPool(
    DB_POOL_MIN,
    DB_POOL_MAX,
    host=DB_HOST,
    port=DB_PORT,
    database=DB_NAME,
    user=DB_USER,
    password=DB_PASSWORD,
)
print("done connecting to database")


def execute_query(querystring, values):
    # Get a connection from the pool
    connection = connection_pool.getconn()
    cursor = connection.cursor()
    rows = []
    
    
    try:
        normalized_query = querystring.upper()
        if values:
            cursor.execute(querystring, values)
        else:
            cursor.execute(querystring)

        if re.match(r'\s*INSERT\b', normalized_query):
            cursor.execute("SELECT LASTVAL()")
            lastid = cursor.fetchone()[0]
            print(lastid)
            rows = lastid
            connection.commit()
        elif re.match(r'\s*(CREATE|UPDATE|ALTER|DROP|TRUNCATE|DELETE)\b', normalized_query):
            connection.commit()
            
        else:
            try:
                rows = cursor.fetchall()
            except Exception as e:
               
                if not any(keyword in normalized_query for keyword in ['ALTER', 'CREATE', 'DROP', 'TRUNCATE']):
                    print(f"Nothing to fetch from {querystring}")

    except Exception as e:
        if "connection pool exhausted" in str(e):
            print("ran out of connections retrying in .5 secs")
            time.sleep(0.5)
            return execute_query(querystring, values)
        print(f"Database error: {e}")
        connection.rollback()
        # print(f"DEBUG: execute_query - rolled back, conn_id={conn_id}")
        raise e
    finally:
        # Return the connection back to the pool
        try:
            connection_pool.putconn(connection)
            # print(f"DEBUG: execute_query - connection returned to pool, conn_id={conn_id}")
        except Exception as e:
            print("no conn")
    return rows


print("connection done, start creating tables")
rows = execute_query(
    """CREATE TABLE IF NOT EXISTS "user"(
userid SERIAL PRIMARY KEY, 
balance INTEGER,
email TEXT,
username TEXT
)""",
    None,
)

rows = execute_query(
    """CREATE TABLE IF NOT EXISTS pipeline(
pipelineid SERIAL PRIMARY KEY,
pipelineuser INTEGER,
slurmaccount TEXT,
system TEXT,
jobdir TEXT,
metadata TEXT,
currentstep INTEGER,
inputdata TEXT,
currentdata TEXT,
name TEXT,
type TEXT default 'object-classification',
FOREIGN KEY(pipelineuser) REFERENCES "user"(userid)
)""",
    None,
)

rows = execute_query(
    """ALTER TABLE pipeline ADD COLUMN IF NOT EXISTS name TEXT"""
    ,None)

rows = execute_query(
    """ALTER TABLE pipeline ADD COLUMN IF NOT EXISTS type TEXT default 'object-classification'"""
    ,None)

rows = execute_query(
    """CREATE TABLE IF NOT EXISTS query_image_configuration(
        id SERIAL PRIMARY KEY,
        objectnessThreshold float default 0.1,
        nmsIoUThreshold float default 0.5,
        similarityThreshold float default 0.2,
        queryImagePath TEXT,
        outputDir TEXT,
        device TEXT,
        method TEXT,
        parentpipelineid INTEGER,
        objectnessThresholdJobId TEXT,
        detectionJobId TEXT,
        system TEXT,
        object_feature_tensor_file_path TEXT,
        is_query_dir BOOLEAN DEFAULT FALSE,
        name TEXT DEFAULT '',
        proposer_ids TEXT DEFAULT '',
        embedder_ids TEXT DEFAULT '',
        is_sahi BOOLEAN DEFAULT FALSE,
        tile_size INTEGER DEFAULT 640,
        overlap_ratio DOUBLE PRECISION DEFAULT 0.1,
        batch_size INTEGER DEFAULT 16,
        proposer_models TEXT DEFAULT '',
        embedder_models TEXT DEFAULT '',
        class_support_paths TEXT DEFAULT '',
        proposal_tensor_paths TEXT DEFAULT '',
        FOREIGN KEY(parentpipelineid) REFERENCES pipeline(pipelineid)
    )""",
    None,
)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS is_query_dir BOOLEAN DEFAULT FALSE""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS name TEXT DEFAULT ''""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS proposer_ids TEXT DEFAULT ''""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS embedder_ids TEXT DEFAULT ''""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS is_sahi BOOLEAN DEFAULT FALSE""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS tile_size INTEGER DEFAULT 640""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS overlap_ratio DOUBLE PRECISION DEFAULT 0.1""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS batch_size INTEGER DEFAULT 16""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS proposer_models TEXT DEFAULT ''""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS embedder_models TEXT DEFAULT ''""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS class_support_paths TEXT DEFAULT ''""",
    None)

rows = execute_query(
    """ALTER TABLE query_image_configuration ADD COLUMN IF NOT EXISTS proposal_tensor_paths TEXT DEFAULT ''""",
    None)


rows = execute_query(
    """CREATE TABLE IF NOT EXISTS object_detection(
        detectionid SERIAL PRIMARY KEY, 
        srcImgDir TEXT,
        outputDir TEXT,
        annotationFilePath TEXT,
        method TEXT,
        model_ids TEXT,
        cropSize INTEGER,
        device TEXT,
        parentpipeline INTEGER,
        generate_class_supports_job_id TEXT,
        system TEXT default 'expanse-tapis',
        class_supports_tensor_file_path TEXT,
        current_query_image_configuration INTEGER,
        percentcomplete int DEFAULT 0,
        FOREIGN KEY(current_query_image_configuration) REFERENCES query_image_configuration(id),
        FOREIGN KEY(parentpipeline) REFERENCES pipeline(pipelineid)
    )""",
    None,
)

rows = execute_query(
    """
    ALTER TABLE object_detection ADD COLUMN IF NOT EXISTS percentcomplete int DEFAULT 0;                 
    """, None)

rows = execute_query(
    """
    ALTER TABLE object_detection ADD COLUMN IF NOT EXISTS name TEXT DEFAULT '';                
    """, None)

rows = execute_query(
    """
    ALTER TABLE object_detection ADD COLUMN IF NOT EXISTS crop_sizes TEXT DEFAULT '';                
    """, None)

rows = execute_query(
    """
    ALTER TABLE object_detection ADD COLUMN IF NOT EXISTS model_names TEXT DEFAULT '';                
    """, None)

rows = execute_query(
    """CREATE TABLE IF NOT EXISTS preprocess(
preprocessid SERIAL PRIMARY KEY, 
parentpipeline INTEGER,
percentcomplete INTEGER,
tapisjob TEXT,
cost INTEGER,
csv TEXT,
shapefile TEXT,
geospatialdata TEXT,
FOREIGN KEY(parentpipeline) REFERENCES pipeline(pipelineid)
)""",
    None,
)

rows = execute_query(
    """CREATE TABLE IF NOT EXISTS imgcrop(
imgcropid SERIAL PRIMARY KEY, 
parentpipeline INTEGER,
percentcomplete INTEGER,
tapisjob TEXT,
srcImgDir TEXT,
dstImgDir TEXT,
points TEXT,
FOREIGN KEY(parentpipeline) REFERENCES pipeline(pipelineid)
)""",
    None,
)

rows = execute_query(
    """CREATE TABLE IF NOT EXISTS extractframe(
extractframeid SERIAL PRIMARY KEY, 
parentpipeline INTEGER,
percentcomplete INTEGER,
tapisjob TEXT,
destDir TEXT,
FOREIGN KEY(parentpipeline) REFERENCES pipeline(pipelineid)
)""",
    None,
)
# NEW: ensure url column exists
execute_query("ALTER TABLE extractframe ADD COLUMN IF NOT EXISTS url TEXT", None)
rows = execute_query(
    """CREATE TABLE IF NOT EXISTS Training(
trainid SERIAL PRIMARY KEY, 
parentpipeline INTEGER,
percentcomplete INTEGER,
tapisjob TEXT,
cost INTEGER,
args TEXT,
gpus INTEGER,
modelsavepath TEXT,
numberlabels INTEGER,
FOREIGN KEY(parentpipeline) REFERENCES pipeline(pipelineid)
)""",
    None,
)

rows = execute_query(
    """CREATE TABLE IF NOT EXISTS Inference(
inferenceid SERIAL PRIMARY KEY, 
parentpipeline INTEGER,
percentcomplete INTEGER,
tapisjob TEXT,
cost INTEGER,
output TEXT,
input TEXT,
modelsavepath TEXT,
FOREIGN KEY(parentpipeline) REFERENCES pipeline(pipelineid)
)""",
    None,
)
rows = execute_query(
    """CREATE TABLE IF NOT EXISTS Visualization(
visualizationid SERIAL PRIMARY KEY, 
parentpipeline INTEGER,
percentcomplete INTEGER,
tapisjob TEXT,
cost INTEGER,
FOREIGN KEY(parentpipeline) REFERENCES pipeline(pipelineid)
)""",
    None,
)

rows = execute_query(
    """CREATE TABLE IF NOT EXISTS user_watch (
userwatchid SERIAL PRIMARY KEY,
pipelineid INTEGER,
refreshtoken TEXT,
watchpath TEXT,
FOREIGN KEY(pipelineid) REFERENCES pipeline(pipelineid)
)""",
    None,
)

rows = execute_query(
    """CREATE TABLE IF NOT EXISTS heatmap (
        heatmapid SERIAL PRIMARY KEY,
        parentpipeline INTEGER UNIQUE,
        percentcomplete INTEGER,
        tapisjob TEXT,
        cost INTEGER,
        json_path TEXT,
        img_dir TEXT,
        grid_width INTEGER,
        grid_height INTEGER,
        spray_mode TEXT,
        spray_levels TEXT,
        spray_thresholds TEXT,
        FOREIGN KEY(parentpipeline) REFERENCES pipeline(pipelineid)
    )""",
    None,
)
# -------------heatmap changes end ---------------------------

try:
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS grid_width INTEGER DEFAULT 30", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS grid_height INTEGER DEFAULT 30", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS spray_mode TEXT DEFAULT 'binary'", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS spray_levels TEXT DEFAULT '[]'", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS spray_thresholds TEXT DEFAULT '[]'", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS generator_mode TEXT DEFAULT 'detection'", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS fov_width_ft DOUBLE PRECISION DEFAULT 29", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS fov_height_ft DOUBLE PRECISION DEFAULT 22", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS gps_offset_x_ft DOUBLE PRECISION DEFAULT 0", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS gps_offset_y_ft DOUBLE PRECISION DEFAULT 0", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS image_width_px INTEGER DEFAULT 4000", None)
    execute_query("ALTER TABLE heatmap ADD COLUMN IF NOT EXISTS image_height_px INTEGER DEFAULT 3000", None)
    print("Successfully added heatmap columns")
except Exception as e:
    print(f"ERROR adding heatmap columns: {e}")
    raise e

# ----------------- object_detector code------------
rows = execute_query(
    """CREATE TABLE IF NOT EXISTS object_detector (
        object_detectorid SERIAL PRIMARY KEY,
        parentpipeline INTEGER UNIQUE,
        percentcomplete INTEGER,
        tapisjob TEXT,
        cost INTEGER,
        class_configs TEXT,
        confidence_threshold REAL,
        input_path TEXT,
        system TEXT,
        output_dir TEXT,
        results_json TEXT,
        patra_model_id INTEGER DEFAULT 30,
        FOREIGN KEY(parentpipeline) REFERENCES pipeline(pipelineid)
    )""",
    None,
)

try:
    execute_query(
        "ALTER TABLE object_detector ADD COLUMN IF NOT EXISTS patra_model_id INTEGER DEFAULT 30",
        None,
    )
    execute_query(
        "UPDATE object_detector SET patra_model_id = 30 WHERE patra_model_id IS NULL",
        None,
    )
    print("Successfully ensured object_detector.patra_model_id column")
except Exception as e:
    print(f"ERROR adding object_detector.patra_model_id: {e}")
    raise e

try:
    execute_query(
        "ALTER TABLE object_detector ADD COLUMN IF NOT EXISTS model_name TEXT DEFAULT ''",
        None,
    )
except Exception as e:
    print(f"ERROR adding object_detector.model_name: {e}")
    raise e

# ------------classifier code----------
rows = execute_query(
    """CREATE TABLE IF NOT EXISTS classifier (
        classifierid SERIAL PRIMARY KEY,
        parentpipeline INTEGER UNIQUE,
        percentcomplete INTEGER,
        tapisjob TEXT,
        cost INTEGER,
        class_configs TEXT,
        similarity_threshold REAL,
        input_json_path TEXT,
        input_images_dir TEXT,
        system TEXT,
        output_dir TEXT,
        results_json TEXT,
        patra_model_id INTEGER DEFAULT 4,
        FOREIGN KEY(parentpipeline) REFERENCES pipeline(pipelineid)
    )""",
    None,
)
try:
    execute_query(
        "ALTER TABLE classifier ADD COLUMN IF NOT EXISTS patra_model_id INTEGER DEFAULT 4",
        None,
    )
    execute_query(
        "UPDATE classifier SET patra_model_id = 4 WHERE patra_model_id IS NULL",
        None,
    )
    print("Successfully ensured classifier.patra_model_id column")
except Exception as e:
    print(f"ERROR adding classifier.patra_model_id: {e}")
    raise e

try:
    execute_query(
        "ALTER TABLE classifier ADD COLUMN IF NOT EXISTS model_name TEXT DEFAULT ''",
        None,
    )
except Exception as e:
    print(f"ERROR adding classifier.model_name: {e}")
    raise e
# -----------end classifier code----------

# -----------workflow tables start----------
rows = execute_query(
    """CREATE TABLE IF NOT EXISTS workflow(
        workflowid SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT DEFAULT '',
        category TEXT DEFAULT 'Custom',
        owner INTEGER,
        is_shared BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW(),
        FOREIGN KEY(owner) REFERENCES "user"(userid)
    )""",
    None,
)

execute_query(
    "ALTER TABLE workflow DROP COLUMN IF EXISTS is_template",
    None,
)

rows = execute_query(
    """CREATE TABLE IF NOT EXISTS workflow_step(
        stepid SERIAL PRIMARY KEY,
        workflowid INTEGER NOT NULL,
        step_key TEXT NOT NULL,
        step_order INTEGER NOT NULL,
        step_type TEXT DEFAULT 'preprocessing',
        display_name TEXT DEFAULT '',
        description TEXT DEFAULT '',
        FOREIGN KEY(workflowid) REFERENCES workflow(workflowid) ON DELETE CASCADE
    )""",
    None,
)

execute_query(
    "ALTER TABLE pipeline ADD COLUMN IF NOT EXISTS workflow_id INTEGER REFERENCES workflow(workflowid)",
    None,
)

rows = execute_query(
    """CREATE TABLE IF NOT EXISTS workflow_publish_requests(
        request_id SERIAL PRIMARY KEY,
        workflow_id INTEGER UNIQUE,
        requested_by INTEGER,
        status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied')),
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW(),
        FOREIGN KEY(workflow_id) REFERENCES workflow(workflowid) ON DELETE CASCADE,
        FOREIGN KEY(requested_by) REFERENCES "user"(userid)
    )""",
    None,
)
# -----------workflow tables end----------


# -----------workflow CRUD functions start----------
def create_workflow(name, description, category, owner_uid, is_shared=False):
    """Create a new workflow in the database.
    
    Args:
        name (str): Workflow name
        description (str): Workflow description
        category (str): Workflow category
        owner_uid (int): Owner user ID
        is_shared (bool): Whether workflow is shared with other users
        
    Returns:
        int: New workflow ID
    """
    print(f"DEBUG: create_workflow - inserting: name={name}, owner_uid={owner_uid}")
    wid = execute_query(
        """INSERT INTO workflow (name, description, category, owner, is_shared)
           VALUES (%s, %s, %s, %s, %s)""",
        (name, description, category, owner_uid, is_shared),
    )
    print(f"DEBUG: create_workflow - returned workflow ID: {wid}")
    return wid


def add_workflow_step(workflowid, step_key, step_order, step_type, display_name, description):
    """Add a step to an existing workflow.
    
    Args:
        workflowid (int): Workflow ID
        step_key (str): Unique step identifier
        step_order (int): Order of step in workflow
        step_type (str): Type/category of step
        display_name (str): Human-readable step name
        description (str): Step description
        
    Returns:
        int: New step ID
    """
    sid = execute_query(
        """INSERT INTO workflow_step (workflowid, step_key, step_order, step_type, display_name, description)
           VALUES (%s, %s, %s, %s, %s, %s)""",
        (workflowid, step_key, step_order, step_type, display_name, description),
    )
    return sid


def get_workflow(workflowid):
    """Retrieve a workflow by ID.
    
    Args:
        workflowid (int): Workflow ID
        
    Returns:
        dict|None: Workflow object or None if not found
    """
    rows = execute_query(
        "SELECT * FROM workflow WHERE workflowid = %s", (workflowid,)
    )
    if not rows:
        return None
    w = rows[0]
    return {
        "id": w[0],
        "name": w[1],
        "description": w[2],
        "category": w[3],
        "owner": w[4],
        "is_shared": w[5],
        "created_at": str(w[6]) if w[6] else None,
        "updated_at": str(w[7]) if w[7] else None,
    }


def get_workflow_steps(workflowid):
    """Retrieve all steps for a workflow, ordered by step_order.
    
    Args:
        workflowid (int): Workflow ID
        
    Returns:
        list: List of workflow step dictionaries
    """
    rows = execute_query(
        "SELECT * FROM workflow_step WHERE workflowid = %s ORDER BY step_order",
        (workflowid,),
    )
    steps = []
    for r in rows:
        steps.append({
            "id": r[0],
            "workflowid": r[1],
            "step_key": r[2],
            "step_order": r[3],
            "step_type": r[4],
            "display_name": r[5],
            "description": r[6],
        })
    return steps


def get_user_workflows(user):
    """Retrieve all workflows owned by a user.
    
    Args:
        user (str): Username
        
    Returns:
        list: List of workflow dictionaries with steps attached
    """
    

    uid = username_to_uid(user)

    rows = execute_query(
        f'SELECT * FROM workflow WHERE owner = %s ORDER BY updated_at desc',
        (uid,)
    )
    print(f"DEBUG: get_user_workflows - query returned {len(rows)} rows for user={user}")

    workflows = []
    for w in rows:
        workflow = {
            "id": w[0],
            "name": w[1],
            "description": w[2],
            "category": w[3],
            "owner": w[4],
            "is_shared": w[5],
            "created_at": str(w[6]) if w[6] else None,
            "updated_at": str(w[7]) if w[7] else None,
        }
        workflows.append(workflow)
        print(f"DEBUG: Workflow {workflow['id']}: {workflow['name']}, updated: {workflow['updated_at']}")
        
    return workflows


def get_shared_workflows(user):
    """Retrieve all workflows shared with a user (excluding own workflows).
    
    Args:
        user (str): Username
        
    Returns:
        list: List of workflow dictionaries with steps attached
    """
    username_to_uid(user)
    query = """
        SELECT *
        FROM workflow
        WHERE is_shared = TRUE AND owner IS NOT NULL
        ORDER BY COALESCE(updated_at, created_at) DESC
    """
    rows = execute_query(query, None)
    workflows = []
    for w in rows:
        owner_name = get_username(w[4]) if w[4] else "Unknown"
        workflows.append(
            {
                "id": w[0],
                "name": w[1],
                "description": w[2],
                "category": w[3],
                "owner": w[4],
                "owner_name": owner_name,
                "is_shared": w[5],
                "created_at": str(w[6]) if w[6] else None,
                "updated_at": str(w[7]) if w[7] else None,
            }
        )
    return workflows


def update_workflow(workflowid, name=None, description=None, category=None, is_shared=None, touch=False):
    """Update workflow metadata.
    
    Args:
        workflowid (int): Workflow ID
        name (str, optional): New workflow name
        description (str, optional): New workflow description
        category (str, optional): New workflow category
        is_shared (bool, optional): New sharing status
        touch (bool): Whether to update timestamp only
        
    Returns:
        bool: True if update successful
    """
    fields = []
    values = []
    if name is not None:
        fields.append("name = %s")
        values.append(name)
    if description is not None:
        fields.append("description = %s")
        values.append(description)
    if category is not None:
        fields.append("category = %s")
        values.append(category)
    if is_shared is not None:
        fields.append("is_shared = %s")
        values.append(is_shared)
    if not fields and not touch:
        return False
    fields.append("updated_at = NOW()")
    values.append(workflowid)
    execute_query(
        f"UPDATE workflow SET {', '.join(fields)} WHERE workflowid = %s",
        tuple(values),
    )
    return True


def delete_workflow_steps(workflowid):
    execute_query(
        "DELETE FROM workflow_step WHERE workflowid = %s", (workflowid,)
    )


def replace_workflow_steps(workflowid, steps):
    """Atomically replace all steps for a workflow in a single transaction.
    
    Args:
        workflowid (int): Workflow ID
        steps (list): List of step dictionaries
        
    Returns:
        bool: True if replacement successful
    """
    """Atomically replace all steps for a workflow in a single transaction."""

    execute_query(f"DELETE FROM workflow_step WHERE workflowid = %s", (workflowid,))
    for i, step in enumerate(steps):
        execute_query(
            f"INSERT INTO workflow_step (workflowid, step_key, step_order, step_type, display_name, description) VALUES (%s, %s, %s, %s, %s, %s)",
            (
                workflowid,
                step.get("step_key", ""),
                step.get("step_order", i + 1),
                step.get("step_type", "preprocessing"),
                step.get("display_name", ""),
                step.get("description", ""),
            ),
        )


def delete_workflow(workflowid):
    """Delete a workflow and all its steps.
    
    Args:
        workflowid (int): Workflow ID
        
    Returns:
        None
    """
    execute_query(
        "DELETE FROM workflow WHERE workflowid = %s", (workflowid,)
    )
    
def create_publish_request(workflow_id, requester_id):
    workflow = execute_query(
        "SELECT workflowid FROM workflow WHERE workflowid = %s",
        (workflow_id,),
    )
    if not workflow:
        return None

    request_id = execute_query(
        """INSERT INTO workflow_publish_requests (workflow_id, requested_by, status)
           VALUES (%s, %s, %s)""",
        (workflow_id, requester_id, "pending"),
    )

    rows = execute_query(
        "SELECT * FROM workflow_publish_requests WHERE request_id = %s",
        (request_id,),
    )
    if not rows:
        return None

    r = rows[0]
    return {
        "request_id": r[0],
        "workflow_id": r[1],
        "requested_by": r[2],
        "status": r[3],
        "created_at": str(r[4]) if r[4] else None,
        "updated_at": str(r[5]) if r[5] else None,
    }


def get_pending_publish_requests():
    rows = execute_query(
        "SELECT * FROM workflow_publish_requests WHERE status = %s ORDER BY created_at",
        ("pending",),
    )
    out = []
    for r in rows:
        out.append({
            "request_id": r[0],
            "workflow_id": r[1],
            "requested_by": r[2],
            "status": r[3],
            "created_at": str(r[4]) if r[4] else None,
            "updated_at": str(r[5]) if r[5] else None,
        })
    return out


def resolve_publish_request(request_id, decision):
    if decision not in ("approved", "denied"):
        return None
    rows = execute_query(
        "SELECT * FROM workflow_publish_requests WHERE request_id = %s",
        (request_id,),
    )
    if not rows:
        return None
    wf_id = rows[0][1]

    execute_query(
        "UPDATE workflow_publish_requests SET status = %s, updated_at = NOW() WHERE request_id = %s",
        (decision, request_id),
    )
    if decision == "approved":
        update_workflow(wf_id, is_shared=True)

    rows = execute_query(
        "SELECT * FROM workflow_publish_requests WHERE request_id = %s",
        (request_id,),
    )
    if not rows:
        return None
    r = rows[0]
    return {
        "request_id": r[0],
        "workflow_id": r[1],
        "requested_by": r[2],
        "status": r[3],
        "created_at": str(r[4]) if r[4] else None,
        "updated_at": str(r[5]) if r[5] else None,
    }    


def get_username(userid):

    rows = execute_query(f'select username from "user" where userid = %s', (userid,))
    return rows[0][0]


def username_to_uid(user):

    rows = execute_query(f'select userid from "user" where username = %s', (user,))
    if rows:
        uid = rows[0][0]
        return uid

    try:
        uid = execute_query('INSERT into "user" (username) values (%s)', (user,))
    except Exception:
        # Race condition: another request inserted this user concurrently
        rows = execute_query(f'select userid from "user" where username = %s', (user,))
        if rows:
            return rows[0][0]
        raise
    ensure_sample_workflow(uid)
    return uid


def create_pipeline_from_workflow(user, workflowid, pipeline_name, slurm_account):
    """Create a pipeline by reading steps from a workflow definition.
    
    Args:
        user (str): Username
        workflowid (int): Workflow ID
        pipeline_name (str): Name for the new pipeline
        slurm_account (str): SLURM account for job execution
        
    Returns:
        str: New pipeline ID
    """
    """Create a pipeline by reading steps from a workflow definition."""
    uid = username_to_uid(user)
    steps = get_workflow_steps(workflowid)
    if not steps:
        return None

    # Determine type from steps
    step_keys = [s["step_key"] for s in steps]
    pipeline_type = "object-detection" if "object_detection" in step_keys else "object-classification"

    pipeid = execute_query(
        "INSERT INTO pipeline (pipelineuser, slurmaccount, name, type, workflow_id) VALUES (%s, %s, %s, %s, %s)",
        (uid, slurm_account, pipeline_name, pipeline_type, workflowid),
    )

    # Map step_key to the table insert used by create_pipeline
    step_key_to_insert = {
        "preprocess": "INSERT INTO preprocess (parentpipeline) VALUES (%s)",
        "imgcrop": "INSERT INTO imgcrop (parentpipeline) VALUES (%s)",
        "extractframe": "INSERT INTO extractframe (parentpipeline) VALUES (%s)",
        "dataC": None,  # Data Collection is a configuration step, no DB table needed (matches old-harvest)
        "dataM": None,  # Data Movement is a configuration step, no DB table needed (matches old-harvest)
        "user_watch": None,  # User Watch is a configuration step, DB entry created later when user configures watch (matches old-harvest)
        "training": "INSERT INTO training (parentpipeline) VALUES (%s)",
        "inference": "INSERT INTO inference (parentpipeline) VALUES (%s)",
        "visualization": "INSERT INTO visualization (parentpipeline) VALUES (%s)",
        # "heatmap": "INSERT INTO heatmap (parentpipeline, percentcomplete, tapisjob, cost, json_path, img_dir, grid_width, grid_height, spray_mode, spray_levels, spray_thresholds) VALUES (%s, 0, '', 0, '', '', 30, 30, 'binary', '[]', '[]')",
        "object_detector": "INSERT INTO object_detector (parentpipeline, percentcomplete, tapisjob, cost, class_configs, confidence_threshold, input_path, output_dir, results_json) VALUES (%s, 0, '', 0, '[]', 0.1, '', '', '')",
        "classifier": "INSERT INTO classifier (parentpipeline, percentcomplete, tapisjob, cost, class_configs, similarity_threshold, input_json_path, input_images_dir, output_dir, results_json) VALUES (%s, 0, '', 0, '[]', 0.0, '', '', '', '')",
        "object_detection": "INSERT INTO object_detection (parentpipeline) VALUES (%s)",
        "shapefile": "INSERT INTO heatmap (parentpipeline, percentcomplete, tapisjob, cost, json_path, img_dir, grid_width, grid_height, spray_mode, spray_levels, spray_thresholds) VALUES (%s, 0, '', 0, '', '', 30, 30, 'binary', '[]', '[]')",
    }

    for step in steps:
        sql = step_key_to_insert.get(step["step_key"])
        if sql:
            execute_query(sql, (pipeid,))

    return str(pipeid)


def ensure_sample_workflow(uid):
    """Create a sample 'Complete Pipeline' workflow for a user if they have none.
    
    Args:
        uid (int): User ID
        
    Returns:
        int|None: Workflow ID if created, None if user already has workflows
    """
    """Create a sample 'Complete Pipeline' workflow for a user if they have none."""
    existing = execute_query(
        "SELECT workflowid FROM workflow WHERE owner = %s LIMIT 1", (uid,)
    )
    if existing:
        return  # user already has workflows

    wid = create_workflow(
        name="Complete Pipeline",
        description="A comprehensive workflow with every available step type for testing.",
        category="Demo",
        owner_uid=uid,
        is_shared=False,
    )

    sample_steps = [
        ("user_watch",      1, "data-watch",         "User Data Watch",       "Watch for new user data and trigger pipeline execution"),
        ("dataC",            2, "data-collection",    "OpenPass",               "Access and collect data using OpenPass system"),
        ("preprocess",       3, "data-preprocessing", "Preprocess Dataset",     "Filter dataset by geographic region, apply labels, and prepare for model training"),
        ("imgcrop",          4, "data-preprocessing", "Crop Images",            "Crop images to region of interest"),
        ("extractframe",     5, "data-collection",    "Extract Frames",         "Extract frames from video data"),
        ("training",         6, "training",            "Model Training",         "Train a model on preprocessed data"),
        ("inference",        7, "inference",           "Model Inference",        "Run inference with the trained model"),
        ("object_detector",  8, "detection",           "Object Detection",      "Detect objects with configurable classes"),
        ("classifier",       9, "classification",      "Object Classification",  "Classify images into categories with similarity scoring"),
        ("shapefile",       10, "shapefile",           "Shapefile Generation",   "Generate heatmaps and shapefiles from inference results"),
    ]
    for step_key, order, stype, dname, desc in sample_steps:
        add_workflow_step(wid, step_key, order, stype, dname, desc)


# -----------workflow CRUD functions end----------


def set_shapefile_config(
    pipeline,
    json_path,
    img_dir,
    grid_width=30,
    grid_height=30,
    spray_mode="binary",
    spray_levels=None,
    spray_thresholds=None,
    generator_mode="detection",
    fov_width_ft=29.0,
    fov_height_ft=22.0,
    gps_offset_x_ft=0.0,
    gps_offset_y_ft=0.0,
    image_width_px=4000,
    image_height_px=3000,
):
    spray_levels_json = json.dumps(spray_levels) if spray_levels else "[]"
    spray_thresholds_json = json.dumps(spray_thresholds) if spray_thresholds else "[]"
    mode = generator_mode if generator_mode in ("detection", "residue") else "detection"
    
    existing = execute_query(
        "SELECT parentpipeline FROM heatmap WHERE parentpipeline=%s",
        (pipeline,),
    )
    
    if existing:
        execute_query(
            "UPDATE heatmap SET json_path=%s, img_dir=%s, grid_width=%s, grid_height=%s, spray_mode=%s, spray_levels=%s, spray_thresholds=%s, generator_mode=%s, fov_width_ft=%s, fov_height_ft=%s, gps_offset_x_ft=%s, gps_offset_y_ft=%s, image_width_px=%s, image_height_px=%s WHERE parentpipeline=%s",
            (
                json_path,
                img_dir,
                grid_width,
                grid_height,
                spray_mode,
                spray_levels_json,
                spray_thresholds_json,
                mode,
                fov_width_ft,
                fov_height_ft,
                gps_offset_x_ft,
                gps_offset_y_ft,
                image_width_px,
                image_height_px,
                pipeline,
            ),
        )
    else:
        execute_query(
            "INSERT INTO heatmap (parentpipeline, json_path, img_dir, grid_width, grid_height, spray_mode, spray_levels, spray_thresholds, generator_mode, fov_width_ft, fov_height_ft, gps_offset_x_ft, gps_offset_y_ft, image_width_px, image_height_px) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (
                pipeline,
                json_path,
                img_dir,
                grid_width,
                grid_height,
                spray_mode,
                spray_levels_json,
                spray_thresholds_json,
                mode,
                fov_width_ft,
                fov_height_ft,
                gps_offset_x_ft,
                gps_offset_y_ft,
                image_width_px,
                image_height_px,
            ),
        )


def get_shapefile_config(pipeline):
    rows = execute_query(
        "SELECT json_path, img_dir, grid_width, grid_height, spray_mode, spray_levels, spray_thresholds, generator_mode, fov_width_ft, fov_height_ft, gps_offset_x_ft, gps_offset_y_ft, image_width_px, image_height_px FROM heatmap WHERE parentpipeline=%s",
        (pipeline,),
    )
    row = rows[0] if rows else None
    if row:
        spray_levels = json.loads(row[5]) if row[5] else []
        spray_thresholds = json.loads(row[6]) if row[6] else []
        return (
            row[0],
            row[1],
            row[2],
            row[3],
            row[4],
            spray_levels,
            spray_thresholds,
            row[7] if row[7] else "detection",
            float(row[8]) if row[8] is not None else 29.0,
            float(row[9]) if row[9] is not None else 22.0,
            float(row[10]) if row[10] is not None else 0.0,
            float(row[11]) if row[11] is not None else 0.0,
            int(row[12]) if row[12] is not None else 4000,
            int(row[13]) if row[13] is not None else 3000,
        )
    return (None, None, 30, 30, "binary", [], [], "detection", 29.0, 22.0, 0.0, 0.0, 4000, 3000)


BASE_DIR = "/fs/ess/PZS0622/harvesthold"


def set_user_watch(pipeline_id, refreshtoken, watchpath):

    rows = execute_query(
        "INSERT INTO user_watch (pipelineid, refreshtoken, watchpath) VALUES (%s, %s, %s)",
        (
            pipeline_id,
            refreshtoken,
            watchpath,
        ),
    )


def get_jobdir(digid):

    rows = execute_query(
        "select jobdir from pipeline where pipelineid = %s ",
        (digid,),
    )
    return rows[0][0]


def get_data_dir(digid):

    rows = execute_query(
        "select currentdata from pipeline where pipelineid = %s ",
        (digid,),
    )
    return rows[0][0]


def get_inputdata(digid):

    rows = execute_query(
        "select inputdata from pipeline where pipelineid = %s",
        (digid,),
    )
    return rows[0][0]


def make_jobdir(dataloc, pipeid, token, js=None):
    if dataloc[-1] == "/":
        dataloc = dataloc[0:-1]
    digidpath = dataloc[0 : dataloc.rfind("/")] + "/harvest_jobs/" + pipeid
    digidpath = digidpath.replace("tapis://", "")
    headers = {"X-Tapis-Token": token, "Content-Type": "application/json"}
    url = f"https://icicleai.tapis.io/v3/files/ops/{(digidpath[0 : digidpath.index('/')])}/"
    rdata = {"path": f"{digidpath[digidpath.index('/') + 1 :]}"}
    response = requests.post(url, data=json.dumps(rdata), headers=headers)
    print(response.content)
    if js:
        headers = {"X-Tapis-Token": token}
        url = f"https://icicleai.tapis.io/v3/files/ops/{digidpath}/labelled_image_info.json"
        rdata = {"file": f"{str(json.dumps(json.loads(js)))}"}
        print(url)
        print(rdata)
        response = requests.post(url, files=rdata, headers=headers)
        print(response.content)
    return digidpath


def get_object_detection_pipeline(id):
    print("db.py getting object detection pipeline for id:", id)
    rows = execute_query('select * from object_detection where parentpipeline = %s', (id,))
    return rows[0] if rows else None


# TODO add in currentstep being set
def create_pipeline(user, data, objectDetection=False):

    userid = username_to_uid(user)
    if objectDetection:
        data["type"] = "object-detection"
        rows = execute_query(
            "INSERT into pipeline (name,pipelineuser,slurmaccount,type) values (%s,%s,%s,%s)",
            (data["name"], userid, data["slurm"], data["type"]),
        )
    else:
        type = "object-classification"
        rows = execute_query(
            "INSERT into pipeline (pipelineuser,slurmaccount,type) values (%s,%s,%s)",
            (userid, data["Slurm"], type)
        )
        
    pipeid = rows
    print(pipeid)

    if objectDetection:
        rows = execute_query(
            "INSERT into object_detection (parentpipeline) values (%s)", (pipeid,)
        )
        return str(pipeid)
        
    if data.get("pr"):
        rows = execute_query(
            "INSERT into preprocess (parentpipeline) values (%s)", (pipeid,)
        )
    if data.get("ic"):
        rows = execute_query(
            "INSERT into imgcrop (parentpipeline) values (%s)", (pipeid,)
        )
    if data.get("t"):
        rows = execute_query(
            "INSERT into training (parentpipeline) values (%s)", (pipeid,)
        )
    if data.get("in"):
        rows = execute_query(
            "INSERT into inference (parentpipeline) values (%s)", (pipeid,)
        )
    if data.get("ef"):
        rows = execute_query(
            "INSERT into extractframe (parentpipeline) values (%s)", (pipeid,)
        )
    if data.get("vi"):
        rows = execute_query(
            "INSERT into visualization (parentpipeline) values (%s)", (pipeid,)
        )
    if data.get("sh"):
        rows = execute_query(
            "INSERT into heatmap (parentpipeline, percentcomplete, tapisjob, cost, json_path, img_dir, grid_width, grid_height, spray_mode, spray_levels, spray_thresholds) values (%s, 0, '', 0, '', '', 30, 30, 'binary', '[]', '[]')",
            (pipeid,),
        )
    if data.get("oj"):
        rows = execute_query(
            "INSERT into object_detector (parentpipeline, percentcomplete, tapisjob, cost, class_configs, confidence_threshold, input_path, output_dir, results_json, patra_model_id, model_name) values (%s, 0, '', 0, '[]', 0.1, '', '', '', 30, '')",
            (pipeid,),
        )
    if data.get("cl"):
        rows = execute_query(
            "INSERT into classifier (parentpipeline, percentcomplete, tapisjob, cost, class_configs, similarity_threshold, input_json_path, input_images_dir, output_dir, results_json, patra_model_id, model_name) values (%s, 0, '', 0, '[]', 0.0, '', '', '', '', 4, '')",
            (pipeid,),
        )
    return str(pipeid)


def get_pipelines(user):

    uid = username_to_uid(user)
    rows = execute_query(f"select * from pipeline where pipelineuser = {uid}", None)
    return rows


def new_get_steps(pipeline, multi=False):
    steps = [
        "Preprocessing",
        "Training",
        "Inference",
        "Visualization",
        "Image Croping",
        "Extracting Frames",
        "Heatmap",
        "Detection",
        "Classifier",
    ]
    out = []
    if pipeline:
        if multi:

            rows = execute_query(
                f"""SELECT COALESCE(p.percentcomplete, 0),
           COALESCE(t.percentcomplete, 0),
           COALESCE(i.percentcomplete, 0),
           COALESCE(v.percentcomplete, 0),
           COALESCE(im.percentcomplete, 0),
           COALESCE(e.percentcomplete, 0),
           COALESCE(h.percentcomplete, 0),
           COALESCE(od.percentcomplete, 0),
           COALESCE(cl.percentcomplete, 0),
           COALESCE(o.percentcomplete, 0),
           p.parentpipeline as p_exists,
           t.parentpipeline as t_exists,
           i.parentpipeline as i_exists,
           v.parentpipeline as v_exists,
           im.parentpipeline as im_exists,
           e.parentpipeline as e_exists,
           h.parentpipeline as h_exists,
           od.parentpipeline as od_exists,
           cl.parentpipeline as cl_exists,
           o.parentpipeline as o_exists
    FROM   preprocess p
           full join training t
                  ON t.parentpipeline = p.parentpipeline
           full join inference i
                  ON i.parentpipeline = p.parentpipeline
           full join visualization v
                  ON v.parentpipeline = p.parentpipeline
           full join imgcrop im
                  ON im.parentpipeline = p.parentpipeline
           full join extractframe e
                  ON e.parentpipeline = p.parentpipeline
           full join heatmap h
                  ON h.parentpipeline = p.parentpipeline
           full join object_detector od
                  ON od.parentpipeline = p.parentpipeline
           full join classifier cl
                  ON cl.parentpipeline = p.parentpipeline
           full join object_detection o
                  on o.parentpipeline = p.parentpipeline       
    WHERE  p.parentpipeline = ANY ( array[{pipeline}] )
            OR t.parentpipeline = ANY ( array[{pipeline}] )
            OR i.parentpipeline = ANY ( array[{pipeline}] )
            OR v.parentpipeline = ANY ( array[{pipeline}] )
            OR im.parentpipeline = ANY ( array[{pipeline}] )
            OR e.parentpipeline = ANY ( array[{pipeline}] )
            OR h.parentpipeline = ANY ( array[{pipeline}] )
            OR od.parentpipeline = ANY ( array[{pipeline}] )
            OR cl.parentpipeline = ANY ( array[{pipeline}] )
            OR o.parentpipeline = ANY ( array[{pipeline}] )
    order by coalesce(p.parentpipeline,t.parentpipeline,i.parentpipeline,v.parentpipeline,im.parentpipeline,e.parentpipeline,h.parentpipeline,od.parentpipeline,cl.parentpipeline,o.parentpipeline); 
    """,
                None,
            )
        else:


            #------------------------------------setting 0 for null values------------------------------------
            rows = execute_query(
                f"""
    select (select CASE WHEN EXISTS (SELECT 1 FROM preprocess WHERE parentpipeline = {pipeline}) THEN COALESCE((SELECT percentcomplete FROM preprocess WHERE parentpipeline = {pipeline}), 0) ELSE NULL END),
           (select CASE WHEN EXISTS (SELECT 1 FROM training WHERE parentpipeline = {pipeline}) THEN COALESCE((SELECT percentcomplete FROM training WHERE parentpipeline = {pipeline}), 0) ELSE NULL END),
           (select CASE WHEN EXISTS (SELECT 1 FROM inference WHERE parentpipeline = {pipeline}) THEN COALESCE((SELECT percentcomplete FROM inference WHERE parentpipeline = {pipeline}), 0) ELSE NULL END),
           (select CASE WHEN EXISTS (SELECT 1 FROM visualization WHERE parentpipeline = {pipeline}) THEN COALESCE((SELECT percentcomplete FROM visualization WHERE parentpipeline = {pipeline}), 0) ELSE NULL END),
           (select CASE WHEN EXISTS (SELECT 1 FROM imgcrop WHERE parentpipeline = {pipeline}) THEN COALESCE((SELECT percentcomplete FROM imgcrop WHERE parentpipeline = {pipeline}), 0) ELSE NULL END),
           (select CASE WHEN EXISTS (SELECT 1 FROM extractframe WHERE parentpipeline = {pipeline}) THEN COALESCE((SELECT percentcomplete FROM extractframe WHERE parentpipeline = {pipeline}), 0) ELSE NULL END),
           (select CASE WHEN EXISTS (SELECT 1 FROM heatmap WHERE parentpipeline = {pipeline}) THEN COALESCE((SELECT percentcomplete FROM heatmap WHERE parentpipeline = {pipeline}), 0) ELSE NULL END),
           (select CASE WHEN EXISTS (SELECT 1 FROM object_detector WHERE parentpipeline = {pipeline}) THEN COALESCE((SELECT percentcomplete FROM object_detector WHERE parentpipeline = {pipeline}), 0) ELSE NULL END),
           (select CASE WHEN EXISTS (SELECT 1 FROM classifier WHERE parentpipeline = {pipeline}) THEN COALESCE((SELECT percentcomplete FROM classifier WHERE parentpipeline = {pipeline}), 0) ELSE NULL END),
           (select CASE WHEN EXISTS (SELECT 1 FROM object_detection WHERE parentpipeline = {pipeline}) THEN COALESCE((SELECT percentcomplete FROM object_detection WHERE parentpipeline = {pipeline}), 0) ELSE NULL END)
    """,
                None,
            )
        for row in rows:
            hold = []
            if multi:
               
                for x in range(len(steps)):
                    exists_idx = x + len(steps)  
                    if row[exists_idx] is not None:  
                        hold.append([steps[x], row[x]])  
            else:
                
                for x in range(len(steps)):
                    if row[x] is not None:
                        hold.append([steps[x], row[x]])
            out.append(hold)
        if not multi:
            out = out[0]
    return out


def get_steps(pipeline):
    start = time.time()
    print(pipeline)
    data = []
    rows = execute_query(
        f"select percentcomplete from preprocess where parentpipeline = {pipeline}",
        None,
    )
    if rows:
        data.append(["Preprocessing", rows[0][0] if rows[0][0] is not None else 100])
    rows = execute_query(
        f"select percentcomplete from training where parentpipeline = {pipeline}", None
    )
    if rows:
        data.append(["Training", rows[0][0] if rows[0][0] is not None else 50])
    rows = execute_query(
        f"select percentcomplete from inference where parentpipeline = {pipeline}", None
    )
    if rows:
        data.append(["Inference", rows[0][0] if rows[0][0] is not None else 0])
    rows = execute_query(
        f"select percentcomplete from visualization where parentpipeline = {pipeline}",
        None,
    )
    if rows:
        data.append(["Visualization", rows[0][0] if rows[0][0] is not None else 0])
    rows = execute_query(
        f"select percentcomplete from imgcrop where parentpipeline = {pipeline}", None
    )
    if rows:
        data.append(["Image Croping", rows[0][0] if rows[0][0] is not None else 0])
    rows = execute_query(
        f"select percentcomplete from extractframe where parentpipeline = {pipeline}",
        None,
    )
    if rows:
        data.append(["Extracting Frames", rows[0][0] if rows[0][0] is not None else 0])
    rows = execute_query(
        f"select percentcomplete from heatmap where parentpipeline = {pipeline}", None
    )
    if rows:
        data.append(["Heatmap", rows[0][0] if rows[0][0] is not None else 0])
    rows = execute_query(
        f"select percentcomplete from object_detector where parentpipeline = {pipeline}", None
    )
    if rows:
        data.append(["Detection", rows[0][0] if rows[0][0] is not None else 0])
    rows = execute_query(
        f"select percentcomplete from classifier where parentpipeline = {pipeline}", None
    )
    if rows:
        data.append(["Classifier", rows[0][0] if rows[0][0] is not None else 0])
    print(data)
    end = time.time()
    print(end - start)
    return data


def get_currentstep(pipeline):
    steps = get_steps(pipeline)
    current = ""
    for step in steps:
        if step[1] > 0:
            current = steps[0]
    return current


def get_preprocessed(pipeline):

    rows = execute_query(
        f"select * from preprocess where parentpipeline = {pipeline}", None
    )
    done = ""
    if rows:
        done = "true"
    return done


def get_imgcroped(pipeline):

    res = execute_query(
        f"select * from imgcrop where parentpipeline = {pipeline}", None
    )
    done = ""
    if res:
        done = "true"
    return done


def get_extractframe(pipeline):

    res = execute_query(
        f"select * from extractframe where parentpipeline = {pipeline}", None
    )
    done = ""
    if res:
        done = "true"
    return done


def get_vis(pipeline):
    print(pipeline)
    rows = execute_query(
        f"select * from visualization where parentpipeline = {pipeline}", None
    )
    done = ""
    if rows:
        done = "true"
    return done


# TODO set the current step in pipeline
def set_preprocessed(pipeline, dataloc, geoloc, shploc, csvloc, token):

    jobdir = make_jobdir(dataloc, pipeline, token)
    rows = execute_query(
        "UPDATE pipeline set jobdir=%s, currentdata=%s, inputdata=%s where pipelineid = %s",
        (jobdir, dataloc, dataloc, pipeline),
    )
    rows = execute_query(
        "UPDATE preprocess set  geospatialdata=%s, shapefile=%s,csv=%s where parentpipeline=%s",
        (
            geoloc,
            shploc,
            csvloc,
            pipeline,
        ),
    )


def set_imgcropped(pipeline, srcImgDir, dstImgDir, points, system, token):

    jobdir = make_jobdir(f"tapis://{system}/{srcImgDir}", pipeline, token)
    print(f"jobdir: {jobdir}")
    rows = execute_query(
        "UPDATE pipeline set jobdir=%s, system=%s where pipelineid = %s",
        (jobdir, system, pipeline),
    )
    rows = execute_query(
        "UPDATE imgcrop set  srcImgDir=%s, dstImgDir=%s, points=%s where parentpipeline= %s",
        (
            srcImgDir,
            dstImgDir,
            points,
            pipeline,
        ),
    )


def set_extract_frames(pipeline, destDir, system, url, token):

    # jobdir = make_jobdir(f'tapis://{system}/{srcImgDir}', pipeline, token)
    # print(f"jobdir: {jobdir}")
    # rows = execute_query(
    #     "UPDATE pipeline set jobdir=%s where pipelineid = %s", (jobdir, pipeline)
    # )
    execute_query(
       "UPDATE pipeline SET system=%s WHERE pipelineid=%s",
        (system, pipeline),
    )
    execute_query(
        "UPDATE extractframe SET destDir=%s, url=%s WHERE parentpipeline=%s",
        (destDir, url, pipeline),
    )

def get_extractframe_config(pipeline):
    """returns (destDir, url) for the extract-frames step"""
    rows = execute_query(
        "SELECT destDir, url FROM extractframe WHERE parentpipeline=%s",
        (pipeline,),
    )
    if rows:
        return rows[0][0], rows[0][1]
    return None, None

def get_pipeline_system(pipeline):
    rows = execute_query("SELECT system FROM pipeline WHERE pipelineid=%s", (pipeline,))
    return rows[0][0] if rows else None


def set_step(pipeline, step):

    print(pipeline)
    print(step)
    rows = execute_query(
        "UPDATE pipeline set currentstep = %s where pipelineid=%s",
        (
            step,
            int(pipeline),
        ),
    )


# TODO set the current step in pipeline
def set_training(pipeline, args, gpus, numlabels, inputdata, token, js=None):

    print(inputdata)
    if inputdata:
        jobdir = make_jobdir(inputdata, pipeline, token, js)
        rows = execute_query(
            "UPDATE pipeline set jobdir=%s, currentdata=%s, inputdata=%s where pipelineid = %s",
            (jobdir, inputdata, inputdata, pipeline),
        )
    rows = execute_query(
        "UPDATE training set args=%s, gpus=%s,numberlabels=%s where parentpipeline=%s",
        (
            args,
            int(gpus),
            numlabels,
            pipeline,
        ),
    )


def set_inference(pipeline, model, inputdata, token):

    if not get_jobdir(pipeline):
        jobdir = make_jobdir(inputdata, pipeline, token)
        rows = execute_query(
            f"UPDATE pipeline set jobdir=%s where pipelineid = %s", (jobdir, pipeline)
        )
    rows = execute_query(
        "UPDATE inference set  modelsavepath=%s, input=%s where parentpipeline=%s",
        (
            model,
            inputdata,
            pipeline,
        ),
    )


def set_currentdata(pipeline, datadir):

    rows = execute_query(
        "UPDATE pipeline set currentdata=%s where pipelineid=%s",
        (
            datadir,
            pipeline,
        ),
    )


def get_numlabels(pipeline):

    rows = execute_query(
        f"select numberlabels from training where parentpipeline = {pipeline}", None
    )
    return rows[0][0]


def get_infresult(pipeline):

    rows = execute_query(
        f"select output from inference where parentpipeline = {pipeline}", None
    )
    return rows[0][0]


def set_infresult(pipeline, loc):

    rows = execute_query(
        "UPDATE inference set output=%s where parentpipeline=%s",
        (
            loc,
            pipeline,
        ),
    )


def set_preprocessjob(pipeline, sid):

    rows = execute_query(
        "UPDATE preprocess set tapisjob=%s where parentpipeline=%s",
        (
            sid,
            pipeline,
        ),
    )


def set_vis_job(pipeline, sid):

    rows = execute_query(
        "UPDATE Visualization set tapisjob=%s where parentpipeline=%s",
        (
            sid,
            pipeline,
        ),
    )


def set_imgcropjob(pipeline, sid):

    rows = execute_query(
        "UPDATE imgcrop set tapisjob=%s where parentpipeline=%s",
        (
            sid,
            pipeline,
        ),
    )


def set_extractframejob(pipeline, sid):

    rows = execute_query(
        "UPDATE extractframe set tapisjob=%s where parentpipeline=%s",
        (
            sid,
            pipeline,
        ),
    )


def set_trainingjob(pipeline, sid):

    rows = execute_query(
        "UPDATE training set tapisjob=%s where parentpipeline=%s",
        (
            sid,
            pipeline,
        ),
    )


def set_inferencejob(pipeline, sid):

    rows = execute_query(
        "UPDATE inference set tapisjob=%s where parentpipeline=%s",
        (
            sid,
            pipeline,
        ),
    )


def get_trainingjob(pipeline):

    rows = execute_query(
        "select tapisjob from training where parentpipeline=%s", (pipeline,)
    )
    return rows[0][0]


def get_inferencejob(pipeline):

    rows = execute_query(
        "select tapisjob from inference where parentpipeline=%s", (pipeline,)
    )
    return rows[0][0]


def get_preprocessjob(pipeline):

    rows = execute_query(
        "select tapisjob from preprocess where parentpipeline=%s", (pipeline,)
    )
    return rows[0][0]


def get_vis_job(pipeline):

    rows = execute_query(
        "select tapisjob from Visualization where parentpipeline=%s", (pipeline,)
    )
    return rows[0][0]


def get_imgcropjob(pipeline):

    rows = execute_query(
        "select tapisjob from imgcrop where parentpipeline=%s", (pipeline,)
    )
    return rows[0][0]


def get_extractframejob(pipeline):

    rows = execute_query(
        "select tapisjob from extractframe where parentpipeline=%s", (pipeline,)
    )
    return rows[0][0]


def get_csv(pipeline):

    rows = execute_query(
        f"select csv from preprocess where parentpipeline = {pipeline}", None
    )
    return rows[0][0]


def get_shp(pipeline):

    res = execute_query(
        f"select shapefile from preprocess where parentpipeline = {pipeline}", None
    )
    if res:
        return res[0][0]
    return None


def get_geo(pipeline):

    rows = execute_query(
        f"select geospatialdata from preprocess where parentpipeline = {pipeline}", None
    )
    return rows[0][0]


def get_trainingargs(pipeline):

    rows = execute_query(
        f"select args from training where parentpipeline = {pipeline}", None
    )
    return rows[0][0]


def get_gpus(pipeline):

    rows = execute_query(
        f"select gpus from training where parentpipeline = {pipeline}", None
    )
    return rows[0][0]


def is_user_pipeline(pipeline, user):
    uid = username_to_uid(user)

    rows = execute_query(
        f"select * from pipeline where pipelineid = {pipeline} and pipelineuser={uid}",
        None,
    )
    return rows


def update_jobs(user, token, id=None, step=None):
    uid = username_to_uid(user)
    if id:
        table = ""
        print(f"step: {step}")
        if step == "Preprocessing":
            table = "preprocess"
        elif step == "Image Croping":
            table = "imgcrop"
        elif step == "Extracting Frames":
            table = "extractframe"
        elif step == "Training":
            table = "training"
        elif step == "Inference":
            table = "inference"
        elif step == "Visualization":
            table = "visualization"
        print(f"table: {table}")
        if table:
            res2 = execute_query(
                f"select tapisjob from {table} where parentpipeline= {id}", None
            )
            uuid = res2[0][0]
            print(uuid)
            headers = {"X-Tapis-Token": token, "content-type": "application/json"}
            if step == "Training":
                headers = {
                    "X-Tapis-Token": get_harvest_token(),
                    "content-type": "application/json",
                }
            url = f"https://icicleai.tapis.io/v3/jobs/{uuid}"
            print(url)
            response = requests.get(url, headers=headers)
            data = response.json()
            print(response)
            print(data["result"]["status"])
            if data["result"]["status"] in "BLOCKED PAUSED FINISHED CANCELLED FAILED":
                set_percentcomplete(id, table, 100)
                # if table == "training":
                #   set_training_percentcomplete(id, 100)

    # TODO when integrated fix for new steps
    else:
        rows = execute_query(
            f"select pipelineid, currentstep from pipeline where (currentstep = 2 or currentstep = 4 or currentstep = 6 or currentstep = 8 or currentstep = 10 or currentstep = 12) and pipelineuser={uid}",
            None,
        )
        for job in rows:
            print(job)
            uuid = ""
            table = ""
            if job[1] == 4:
                table = "preprocess"
            elif job[1] == 6:
                table = "imgcrop"
            elif job[1] == 2:
                table = "extractframe"
            elif job[1] == 8:
                table = "training"
            elif job[1] == 10:
                table = "inference"
            elif job[1] == 12:
                table = "visualization"
            res2 = execute_query(
                f"select tapisjob from {table} where parentpipeline= {job[0]}"
            )
            uuid = res2[0][0]
            if uuid and uuid is not "0":
                print(uuid)
                headers = {"X-Tapis-Token": token, "content-type": "application/json"}
                url = f"https://icicleai.tapis.io/v3/jobs/{uuid}"
                print(url)
                response = requests.get(url, headers=headers)
                data = response.json()
                print(data["result"]["status"])
                if (
                    data["result"]["status"]
                    in "BLOCKED PAUSED FINISHED CANCELLED FAILED"
                ):
                    set_step(job[0], job[1] + 1)
                    if table == "training":
                        set_training_percentcomplete(job[0], 100)


def set_percentcomplete(pipeline, table, percent):

    rows = execute_query(
        f"UPDATE {table} set percentcomplete=%s where parentpipeline=%s",
        (
            percent,
            pipeline,
        ),
    )


def get_inference_models(user):
    uid = username_to_uid(user)

    print("here")
    # TODO add name of model
    rows = execute_query(
        f"select modelsavepath from training t, pipeline p where t.parentpipeline=p.pipelineid and p.pipelineuser={uid}",
        None,  # and t.percentcomplete=100 "
    )

    return [x[0] for x in rows if x[0]]


def get_inf_model(pipeline):

    rows = execute_query(
        f"select modelsavepath from inference where parentpipeline = {pipeline}", None
    )
    return rows[0][0]


def get_inf_data(pipeline):

    rows = execute_query(
        f"select input from inference where parentpipeline = {pipeline}", None
    )
    return rows[0][0]


def set_training_model(pipeline, model):

    rows = execute_query(
        "UPDATE training set modelsavepath=%s where parentpipeline=%s",
        (
            model,
            pipeline,
        ),
    )


def set_inference_model(pipeline, model):

    rows = execute_query(
        "UPDATE inference set modelsavepath=%s where parentpipeline=%s",
        (
            model,
            pipeline,
        ),
    )


def get_slurmaccount(digid):

    rows = execute_query(
        "select slurmaccount from pipeline where pipelineid = %s", (digid,)
    )
    return rows[0][0]


# Get the user ID associated with the pipeline


def get_username_from_pipelineid(pipeline_id):

    rows = execute_query(
        "SELECT pipelineuser FROM pipeline WHERE pipelineid = %s", (pipeline_id,)
    )
    user_row = rows[0]
    if user_row:
        userid = user_row[0]
        # Now get the username for that user ID
        rows = execute_query('SELECT username FROM "user" WHERE userid = %s', (userid,))
        username_row = rows[0]
        if username_row:
            return username_row[0]
    return None  # If not found


def get_refresh_token_with_watch_path(watch_path, pipeline_id):

    rows = execute_query(
        "SELECT refreshtoken FROM user_watch WHERE watchpath = %s and pipelineid = %s",
        (watch_path, pipeline_id),
    )
    username_row = rows[0]
    if username_row:
        return username_row[0]


def has_preprocess_entry(pipeline_id):
    """
    Returns True if there is an entry in the preprocess table for the given pipeline_id, else False.
    """

    rows = execute_query(
        "SELECT 1 FROM preprocess WHERE parentpipeline = %s LIMIT 1", (pipeline_id,)
    )
    result = rows
    return len(result) != 0


def has_training_entry(pipeline_id):
    """
    Returns True if there is an entry in the training table for the given pipeline_id, else False.
    """

    rows = execute_query(
        "SELECT 1 FROM Training WHERE parentpipeline = %s LIMIT 1", (pipeline_id,)
    )
    result = rows
    return len(result) != 0


def has_user_watch_entry(pipeline_id):
    """
    Returns True if there is an entry in the user watch table for the given pipeline_id, else False.
    """

    rows = execute_query(
        "SELECT 1 FROM user_watch WHERE pipelineid = %s LIMIT 1", (pipeline_id,)
    )
    result = rows
    return len(result) != 0


def get_pipeline_id_from_watch_path(watchpath):
    """
    Returns the pipeline id for a given watchpath from the user_watch table.
    Returns None if no entry is found.
    """

    rows = execute_query(
        "SELECT pipelineid FROM user_watch WHERE watchpath = %s LIMIT 1", (watchpath,)
    )
    result = rows[0]
    if result:
        return result[0]
    return None


def get_harvest_token():
    res = requests.get(
        "https://icicleai.tapis.io/v3/files/postits/redeem/5df9b8a3-0476-45b5-8547-0c2bc898ccda-010"
    )
    token = res.text
    return token.strip()


def decrement_step(pipeId):
    rows = execute_query(
        f"UPDATE pipeline set currentstep = currentstep - 1 where pipelineid={pipeId}",
        None,
    )
    if rows:
        return True
    return False


# -------------heatmap functions start ---------------------------
def set_heatmapjob(pipeline, sid):
    rows = execute_query(
        "UPDATE heatmap SET tapisjob=%s WHERE parentpipeline=%s",
        (sid, pipeline),
    )


def get_heatmapjob(pipeline):
    rows = execute_query(
        "SELECT tapisjob FROM heatmap WHERE parentpipeline=%s",
        (pipeline,),
    )
    row = rows[0] if rows else None
    return row[0] if row else None


def set_heatmap_percentcomplete(pipeline, percent):
    rows = execute_query(
        "UPDATE heatmap SET percentcomplete=%s WHERE parentpipeline=%s",
        (percent, pipeline),
    )


def create_heatmap_entry(pipeline):
    rows = execute_query(
        "INSERT INTO heatmap (parentpipeline) VALUES (%s)",
        (pipeline,),
    )
    return rows

# ----------------- object_detector code------------
def set_object_detector_config(
    pipeline,
    class_configs,
    confidence_threshold=0.1,
    input_path="",
    system="expanse-tapis",
    model_name="",
):
    class_configs_json = json.dumps(class_configs) if class_configs else "[]"
    mn = str(model_name or "").strip()
    rows = execute_query(
        "UPDATE object_detector SET class_configs=%s, confidence_threshold=%s, input_path=%s, system=%s, model_name=%s WHERE parentpipeline=%s",
        (class_configs_json, confidence_threshold, input_path, system, mn, pipeline),
    )
    return rows

def get_object_detector_config(pipeline):
    rows = execute_query(
        "SELECT class_configs, confidence_threshold, input_path, system, model_name FROM object_detector WHERE parentpipeline=%s",
        (pipeline,),
    )
    if rows:
        config = rows[0]
        mn = config[4] if len(config) > 4 and config[4] is not None else ""
        return {
            "class_configs": json.loads(config[0]) if config[0] else [],
            "confidence_threshold": config[1],
            "input_path": config[2] if config[2] else "",
            "system": config[3] if config[3] else "expanse-tapis",
            "model_name": str(mn).strip() if mn else "",
        }
    return None

def update_object_detector_progress(pipeline, percentcomplete, tapisjob="", cost=0, output_dir="", results_json=""):
    rows = execute_query(
        "UPDATE object_detector SET percentcomplete=%s, tapisjob=%s, cost=%s, output_dir=%s, results_json=%s WHERE parentpipeline=%s",
        (percentcomplete, tapisjob, cost, output_dir, results_json, pipeline),
    )
    return rows


def get_object_detectorjob(pipeline):
    rows = execute_query(
        "SELECT tapisjob FROM object_detector WHERE parentpipeline=%s",
        (pipeline,),
    )
    row = rows[0] if rows else None
    return row[0] if row else None


def set_object_detectorjob(pipeline, sid):
    rows = execute_query(
        "UPDATE object_detector SET tapisjob=%s WHERE parentpipeline=%s",
        (sid, pipeline),
    )
    return rows

# ------------classifier code----------
def set_classifier_config(
    pipeline,
    class_configs,
    input_json_path="",
    input_images_dir="",
    system="expanse-tapis",
    model_name="",
):
    class_configs_json = json.dumps(class_configs) if class_configs else "[]"
    mn = str(model_name or "").strip()
    rows = execute_query(
        "UPDATE classifier SET class_configs=%s, similarity_threshold=%s, input_json_path=%s, input_images_dir=%s, system=%s, model_name=%s WHERE parentpipeline=%s",
        (class_configs_json, 0.0, input_json_path, input_images_dir, system, mn, pipeline),
    )
    return rows

def get_classifier_config(pipeline):
    rows = execute_query(
        "SELECT class_configs, similarity_threshold, input_json_path, input_images_dir, system, model_name FROM classifier WHERE parentpipeline=%s",
        (pipeline,),
    )
    if rows:
        config = rows[0]
        mn = config[5] if len(config) > 5 and config[5] is not None else ""
        return {
            "class_configs": json.loads(config[0]) if config[0] else [],
            "input_json_path": config[2] if config[2] else "",
            "input_images_dir": config[3] if config[3] else "",
            "system": config[4] if config[4] else "expanse-tapis",
            "model_name": str(mn).strip() if mn else "",
        }
    return None

def update_classifier_progress(pipeline, percentcomplete, tapisjob="", cost=0, output_dir="", results_json=""):
    rows = execute_query(
        "UPDATE classifier SET percentcomplete=%s, tapisjob=%s, cost=%s, output_dir=%s, results_json=%s WHERE parentpipeline=%s",
        (percentcomplete, tapisjob, cost, output_dir, results_json, pipeline),
    )
    return rows

def get_classifierjob(pipeline):
    rows = execute_query(
        "SELECT tapisjob FROM classifier WHERE parentpipeline=%s",
        (pipeline,),
    )
    row = rows[0] if rows else None
    return row[0] if row else None

def set_classifierjob(pipeline, sid):
    rows = execute_query(
        "UPDATE classifier SET tapisjob=%s WHERE parentpipeline=%s",
        (sid, pipeline),
    )
    return rows
# -----------end classifier code----------


def get_heatmap_percentcomplete(pipeline):
    """Get the percent complete for a heatmap pipeline"""
    rows = execute_query(
        "SELECT percentcomplete FROM heatmap WHERE parentpipeline=%s",
        (pipeline,),
    )
    row = rows[0] if rows else None
    return row[0] if row else None


def has_heatmap_entry(pipeline_id):
    rows = execute_query(
        "SELECT 1 FROM heatmap WHERE parentpipeline = %s LIMIT 1", (pipeline_id,)
    )
    result = rows
    return len(result) != 0


# -------------heatmap functions end ---------------------------

# -------------object detection functions start ---------------------------
def create_object_detection_entry(id, data):
    cropSize = 1024
    if 'cropSize' not in data or not isinstance(data['cropSize'], (int)):
        if 'cropSize' in data and isinstance(data['cropSize'], str):
            try:
                parsed_list = json.loads(data['cropSize'])
                if isinstance(parsed_list, list) and parsed_list:
                    cropSize = int(parsed_list[0])
            except (json.JSONDecodeError, ValueError, IndexError):
                cropSize = 1024
                pass
    else :
        cropSize = data['cropSize']   

    rows = execute_query(
        "UPDATE object_detection SET system = %s, srcImgDir = %s, annotationFilePath = %s, model_ids = %s, method = %s, device = %s, outputDir = %s, cropSize = %s, name = %s, crop_sizes = %s, model_names = %s WHERE parentpipeline = %s",
        (
            data["system"],
            data["srcImgDir"],
            data["annotationFilePath"],
            data["model_ids"],
            data["method"],
            data["device"],
            data["outputDir"],
            cropSize,
            data.get("name", ""),
            data.get("crop_sizes", ""),
            data.get("model_names", ""),
            id,
        ),
    )
    return rows

def update_object_detection(
    query_id: int,
    updates: dict
):
    """Update a object detection entry"""
    update_fields = []
    values = []

    for key, value in updates.items():
        if key in [
            "srcImgDir",
            "annotationFilePath",
            "cropSize",
            "device",
            "modelName",
            "method",
            "system",
            "outputDir",
            "class_supports_tensor_file_path",
            "generate_class_supports_job_id",
            "current_query_image_configuration",
            "name",
            "crop_sizes"
        ]:
            update_fields.append(f"{key} = %s")
            values.append(value)

    if not update_fields:
        return False

    values.append(query_id)
    query = f"""UPDATE object_detection
               SET {', '.join(update_fields)} 
               WHERE parentpipeline = %s"""

    rows = execute_query(query, tuple(values))
    return True

def create_query_image_configuration(
    pipeline_id: int,
    query_data: dict
):
    """Create a new query image detection entry"""
    rows = execute_query(
        """INSERT INTO query_image_configuration
        (objectnessThreshold, nmsIoUThreshold, similarityThreshold,
        queryImagePath, outputDir, device, proposer_ids, embedder_ids, batch_size, is_sahi, tile_size, overlap_ratio, method, parentpipelineid, system, is_query_dir, name)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
        (
            query_data.get('objectnessThreshold', 0.1),
            query_data.get('nmsIoUThreshold', 0.5),
            query_data.get('similarityThreshold', 0.2),
            query_data['queryImagePath'],
            query_data['outputDir'],
            query_data['device'],
            query_data.get('proposer_ids', ''),
            query_data.get('embedder_ids', ''),
            query_data.get('batch_size', 4),
            query_data.get('enableSahi', False),
            query_data.get('tileSize', 960),
            query_data.get('overlap_ratio', 0.25),
            query_data['method'],
            pipeline_id,
            query_data['system'],
            query_data.get('is_query_dir', False),
            query_data.get('name', '')
        )
    )
    return rows

def get_query_image_configuration(query_id: int):
    """Get a query image configuration entry by ID"""
    rows = execute_query(
        "SELECT * FROM query_image_configuration WHERE id = %s",
        (str(query_id),)
    )
    return rows[0] if rows else None

def get_all_query_configurations(pipeline_id: int):
    """Get all queries for a pipeline"""
    rows = execute_query(
        "SELECT * FROM query_image_configuration WHERE parentpipelineid = %s",
        (pipeline_id,)
    )
    if not rows:
        return []
    data = []
    for row in rows:
        data.append({
            'id': row[0],
            'objectnessThreshold': row[1],
            'nmsIoUThreshold': row[2],
            'similarityThreshold': row[3],
            'queryImagePath': row[4],
            'outputDir': row[5],
            'device': row[6],
            'method': row[7],
            'objectnessThresholdJobId': row[9],
            'detectionJobId': row[10],
            'system': row[11],
            'object_feature_tensor_file_path': row[12],
            'name' : row[14],
            'proposer_ids': row[15],
            'embedder_ids': row[16],
            'is_sahi': row[17],
            'tile_size': row[18],
            'overlap_ratio': row[19],
            'batch_size': row[20],
            'proposer_models': row[21] if len(row) > 21 else "",
            'embedder_models': row[22] if len(row) > 22 else "",
            'class_support_paths': row[23] if len(row) > 23 else "",
            'proposal_tensor_paths': row[24] if len(row) > 24 else ""
        })
    print(data)    
    return data

def update_query_image_configuration(
    query_id: int,
    updates: dict
):
    """Update a query image configuration entry"""
    update_fields = []
    values = []

    for key, value in updates.items():
        if key in [
            "objectnessThreshold",
            "nmsIoUThreshold",
            "similarityThreshold",
            "queryImagePath",
            "device",
            "proposer_ids",
            "embedder_ids",
            "proposer_models",
            "embedder_models",
            "batch_size",
            "is_sahi",
            "tile_size",
            "overlap_ratio",
            "method",
            "system",
            "outputDir",
            "object_feature_tensor_file_path",
            "detectionJobId",
            "objectnessThresholdJobId",
            "is_query_dir",
            "name",
            "class_support_paths",
            "proposal_tensor_paths"
        ]:
            update_fields.append(f"{key} = %s")
            values.append(value)

    if not update_fields:
        return False

    values.append(query_id)
    query = f"""UPDATE query_image_configuration
               SET {', '.join(update_fields)} 
               WHERE id = %s"""

    rows = execute_query(query, tuple(values))
    return True


def update_current_configuration(id: int, pipeline_id: int):
    """Set the current configuration for a pipeline"""
    rows = execute_query(
        "UPDATE object_detection SET current_query_image_configuration=%s WHERE parentpipeline=%s",
        (id, pipeline_id),
    )
    return True if rows else False

def get_latest_query_image_configuration_id(parentpipeid: int, parentodid: int) -> int:
    """Get the latest (highest) configuration ID for a given pipeline and object detection ID"""
    rows = execute_query(
        """SELECT id FROM query_image_configuration
           WHERE parentpipelineid = %s ORDER BY id DESC LIMIT 1""",
        (parentpipeid,)
    )
    return rows[0][0] if rows else None

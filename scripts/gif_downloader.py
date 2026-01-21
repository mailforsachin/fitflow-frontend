import requests
import mysql.connector
import time
import json
import os
import sys
from datetime import datetime
from mysql.connector import Error, errorcode

# ========== CONFIGURATION ==========
DB_CONFIG = {
    "host": "localhost",
    "user": "fitflow_user",
    "password": "StrongPassword123!",
    "database": "fitflow_db",
    "autocommit": False
}

GIPHY_API_KEY = "YOUR_NEW_GIPHY_API_KEY_HERE"
RATE_LIMIT_PER_HOUR = 100
SAFETY_MARGIN = 10
MAX_CALLS_PER_HOUR = RATE_LIMIT_PER_HOUR - SAFETY_MARGIN
DELAY_BETWEEN_CALLS = 40

STATUS_FILE = "gif_download_status.json"
LOG_FILE = "gif_download.log"
CHECKPOINT_FILE = "gif_checkpoint.json"  # For crash recovery

# ========== CONNECTION MANAGEMENT ==========

def get_db_connection(max_retries=5):
    """Get database connection with retry logic"""
    for attempt in range(max_retries):
        try:
            conn = mysql.connector.connect(**DB_CONFIG)
            log_message(f"Database connection established (attempt {attempt + 1})")
            return conn
        except Error as e:
            log_message(f"Database connection failed (attempt {attempt + 1}): {e}")
            if attempt < max_retries - 1:
                wait_time = 2 ** attempt  # Exponential backoff
                log_message(f"Retrying in {wait_time} seconds...")
                time.sleep(wait_time)
            else:
                log_message("Max retries reached. Giving up.")
                raise
    return None

def save_checkpoint(exercise_id, exercise_name, gif_url=None):
    """Save checkpoint after each exercise"""
    checkpoint = {
        "last_exercise_id": exercise_id,
        "last_exercise_name": exercise_name,
        "last_gif_url": gif_url,
        "timestamp": datetime.now().isoformat(),
        "success": gif_url is not None
    }
    with open(CHECKPOINT_FILE, 'w') as f:
        json.dump(checkpoint, f, indent=2)

def load_checkpoint():
    """Load last checkpoint"""
    if os.path.exists(CHECKPOINT_FILE):
        try:
            with open(CHECKPOINT_FILE, 'r') as f:
                return json.load(f)
        except:
            pass
    return None

# ========== CORE FUNCTIONS ==========

def log_message(message):
    """Log messages to file and console"""
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    log_entry = f"[{timestamp}] {message}"
    
    print(log_entry)
    with open(LOG_FILE, 'a') as f:
        f.write(log_entry + "\n")

def load_status():
    """Load download status from file"""
    if os.path.exists(STATUS_FILE):
        try:
            with open(STATUS_FILE, 'r') as f:
                return json.load(f)
        except:
            pass
    
    return {
        "processed_exercises": [],
        "total_calls_today": 0,
        "last_processed_date": datetime.now().strftime("%Y-%m-%d"),
        "started_at": datetime.now().isoformat(),
        "errors": [],
        "resume_count": 0
    }

def save_status(status):
    """Save download status to file"""
    with open(STATUS_FILE, 'w') as f:
        json.dump(status, f, indent=2)

def fetch_gif_with_retry(exercise_name, category, max_retries=3):
    """Fetch GIF URL with retry logic"""
    for attempt in range(max_retries):
        try:
            search_query = f"{exercise_name} exercise" if category == "other" else f"{exercise_name} {category.lower()} exercise"
            
            url = "https://api.giphy.com/v1/gifs/search"
            params = {
                "api_key": GIPHY_API_KEY,
                "q": search_query,
                "limit": 2,
                "rating": "g",
                "lang": "en"
            }
            
            response = requests.get(url, params=params, timeout=15)
            
            if response.status_code == 429:  # Rate limit
                log_message("Rate limit hit. Sleeping 65 minutes...")
                time.sleep(3900)  # 65 minutes
                continue
                
            data = response.json()
            
            if data.get("data") and len(data["data"]) > 0:
                return data["data"][0]["images"]["original"]["url"]
                
        except requests.exceptions.Timeout:
            log_message(f"Timeout (attempt {attempt + 1})")
            if attempt < max_retries - 1:
                time.sleep(5 * (attempt + 1))
        except requests.exceptions.ConnectionError:
            log_message(f"Connection error (attempt {attempt + 1})")
            if attempt < max_retries - 1:
                time.sleep(10 * (attempt + 1))
        except Exception as e:
            log_message(f"API error: {str(e)[:100]}")
    
    return None

def process_exercise_batch():
    """Main processing logic with resilience"""
    status = load_status()
    
    # Check if we should resume from checkpoint
    checkpoint = load_checkpoint()
    if checkpoint and status.get("resume_count", 0) < 5:
        log_message(f"Resuming from checkpoint: {checkpoint['last_exercise_name']}")
        status["resume_count"] = status.get("resume_count", 0) + 1
    
    db = None
    cursor = None
    
    try:
        # Connect to database
        db = get_db_connection()
        cursor = db.cursor(dictionary=False)
        
        # Get unprocessed exercises
        processed_ids = status["processed_exercises"]
        
        if processed_ids:
            placeholders = ', '.join(['%s'] * len(processed_ids))
            query = f"""
                SELECT id, name, category 
                FROM exercises 
                WHERE (image_url IS NULL OR image_url = '') 
                AND id NOT IN ({placeholders})
                ORDER BY id
                LIMIT 20  # Smaller batch for safety
            """
            cursor.execute(query, processed_ids)
        else:
            query = """
                SELECT id, name, category 
                FROM exercises 
                WHERE image_url IS NULL OR image_url = ''
                ORDER BY id
                LIMIT 20
            """
            cursor.execute(query)
        
        exercises = cursor.fetchall()
        
        if not exercises:
            log_message("No more exercises to process")
            return False  # Signal completion
        
        # Process batch
        for ex_id, ex_name, ex_category in exercises:
            log_message(f"Processing: {ex_name} (ID: {ex_id})")
            
            # Rate limiting
            if status["total_calls_today"] >= MAX_CALLS_PER_HOUR:
                log_message(f"Hourly limit reached. Sleeping 61 minutes...")
                time.sleep(3660)
                status["total_calls_today"] = 0
                status["last_processed_date"] = datetime.now().strftime("%Y-%m-%d")
            
            # Fetch GIF
            gif_url = fetch_gif_with_retry(ex_name, ex_category)
            
            # Update status
            status["total_calls_today"] += 1
            status["processed_exercises"].append(ex_id)
            
            # Save checkpoint BEFORE database update
            save_checkpoint(ex_id, ex_name, gif_url)
            
            if gif_url:
                # Update database
                try:
                    update_sql = """
                        UPDATE exercises 
                        SET image_url = %s, 
                            updated_at = CURRENT_TIMESTAMP 
                        WHERE id = %s
                    """
                    cursor.execute(update_sql, (gif_url, ex_id))
                    db.commit()
                    log_message(f"  ✓ Updated with GIF")
                except Error as e:
                    log_message(f"  ✗ Database update failed: {e}")
                    db.rollback()
                    # Don't mark as processed if DB update failed
                    status["processed_exercises"].remove(ex_id)
            else:
                log_message(f"  ✗ No GIF found")
                # Still mark as processed to avoid retrying endlessly
            
            # Save status periodically
            save_status(status)
            
            # Delay between calls
            log_message(f"Waiting {DELAY_BETWEEN_CALLS}s...")
            time.sleep(DELAY_BETWEEN_CALLS)
        
        return True  # More to process
        
    except Error as e:
        log_message(f"Database error: {e}")
        if db:
            db.rollback()
        # Don't save status here - let it resume from checkpoint
        return True  # Signal to retry
        
    except Exception as e:
        log_message(f"Unexpected error: {e}")
        import traceback
        traceback.print_exc()
        return True  # Signal to retry
        
    finally:
        if cursor:
            cursor.close()
        if db and db.is_connected():
            db.close()

# ========== MAIN WITH SUPERVISION ==========

def main():
    """Supervised main function that handles crashes"""
    log_message("=" * 60)
    log_message("GIF Download Manager Started")
    log_message("=" * 60)
    
    if GIPHY_API_KEY == "YOUR_NEW_GIPHY_API_KEY_HERE":
        log_message("ERROR: Please set your GIPHY API key!")
        sys.exit(1)
    
    # Create a PID file to track running process
    PID_FILE = "gif_download.pid"
    
    # Check if already running
    if os.path.exists(PID_FILE):
        with open(PID_FILE, 'r') as f:
            old_pid = f.read().strip()
        log_message(f"Warning: PID file exists (PID: {old_pid})")
        # You could check if process is actually running here
    
    # Write current PID
    with open(PID_FILE, 'w') as f:
        f.write(str(os.getpid()))
    
    try:
        max_attempts = 1000  # Large number for long-running
        completed = False
        
        for attempt in range(max_attempts):
            log_message(f"\n--- Processing Attempt {attempt + 1} ---")
            
            more_to_process = process_exercise_batch()
            
            if not more_to_process:
                completed = True
                break
            
            # Brief pause between attempts
            time.sleep(5)
        
        if completed:
            log_message("\n" + "=" * 60)
            log_message("PROCESS COMPLETED SUCCESSFULLY!")
            log_message("=" * 60)
            
            # Clean up checkpoint
            if os.path.exists(CHECKPOINT_FILE):
                os.remove(CHECKPOINT_FILE)
        else:
            log_message(f"Reached maximum attempts ({max_attempts})")
            
    except KeyboardInterrupt:
        log_message("\nProcess interrupted by user")
    except Exception as e:
        log_message(f"Fatal error in main: {e}")
    finally:
        # Clean up PID file
        if os.path.exists(PID_FILE):
            os.remove(PID_FILE)
        
        log_message("Process ended")

# ========== RUN AS BACKGROUND SERVICE ==========

def run_as_service():
    """Run the script as a persistent service"""
    import daemon
    import daemon.pidfile
    
    pid_path = "/tmp/gif_downloader.pid"
    
    context = daemon.DaemonContext(
        working_directory=os.getcwd(),
        umask=0o002,
        pidfile=daemon.pidfile.PIDLockFile(pid_path),
        stdout=open(LOG_FILE, 'a+'),
        stderr=open(LOG_FILE, 'a+')
    )
    
    with context:
        main()

if __name__ == "__main__":
    print("=" * 70)
    print("GIF Download Script")
    print("=" * 70)
    print("Options:")
    print("1. Run once (for testing)")
    print("2. Run as background service (requires python-daemon)")
    print("3. Check status")
    print("=" * 70)
    
    choice = input("Choose option (1/2/3): ").strip()
    
    if choice == "1":
        main()
    elif choice == "2":
        try:
            import daemon
            run_as_service()
        except ImportError:
            print("Please install python-daemon: pip install python-daemon")
            sys.exit(1)
    elif choice == "3":
        if os.path.exists(STATUS_FILE):
            with open(STATUS_FILE, 'r') as f:
                status = json.load(f)
            print(f"Processed: {len(status['processed_exercises'])} exercises")
            print(f"Calls today: {status['total_calls_today']}")
            print(f"Started: {status.get('started_at', 'N/A')}")
        else:
            print("No status file found")
    else:
        print("Invalid choice")

import argparse
import requests
import time
import random
import string
import uuid

API_URL = "http://localhost:3001/events"

def generate_session_id():
    return "sess_" + "".join(random.choices(string.ascii_lowercase + string.digits, k=8))

def post_event(event):
    try:
        requests.post(API_URL, json=event)
    except Exception as e:
        print(f"Error posting event: {e}")

def create_event(session_id, step, action, input_text, output_text, status):
    return {
        "session_id": session_id,
        "timestamp": int(time.time() * 1000) + random.randint(-100, 100), # Noise
        "step": step,
        "action": action,
        "input": input_text,
        "output": output_text,
        "metadata": {
            "status": status
        }
    }

def generate_scenario_events(scenario_type):
    events = []
    sid = generate_session_id()
    
    if scenario_type == "normal":
        actions = [
            ("read_file", "read config.json", "content", "success"),
            ("llm_call", "parse config to dict", "dict", "success"),
            ("run_command", "npm run build", "building...", "success"),
            ("write_file", "write output index.js", "done", "success"),
        ]
        for i, (action, inp, out, status) in enumerate(actions):
            events.append(create_event(sid, i, action, inp, out, status))
            
    elif scenario_type == "loop":
        actions = []
        for i in range(2):
            actions.append(("read_file", "checking file status", "data", "success"))
        # Loop actions - share keywords
        actions.append(("run_command", "check git status for loop file", "nothing", "success"))
        actions.append(("run_command", "run status check again on loop", "nothing", "success"))
        actions.append(("run_command", "verify loop status command", "nothing", "success"))
        actions.append(("run_command", "execute loop file check status", "nothing", "success"))
        actions.append(("run_command", "loop status monitor", "nothing", "success"))

        for i, (action, inp, out, status) in enumerate(actions):
            events.append(create_event(sid, i, action, inp, out, status))
            
    elif scenario_type == "drift":
        # First 3 related to 'database setup'
        actions = [
            ("run_command", "install postgresql database", "ok", "success"),
            ("write_file", "configure database url credentials", "ok", "success"),
            ("run_command", "start postgresql database server", "ok", "success"),
            # Intermediate
            ("llm_call", "what to do next", "read docs", "success"),
            # Last 3 completely drifted to 'frontend css styling'
            ("write_file", "add flexbox css styling", "ok", "success"),
            ("run_command", "compile css styles for UI", "ok", "success"),
            ("read_file", "read css layout styles", "ok", "success")
        ]
        for i, (action, inp, out, status) in enumerate(actions):
            events.append(create_event(sid, i, action, inp, out, status))
            
    elif scenario_type == "failure":
        actions = [
            ("run_command", "npm i unknown-package", "error 404", "failure"),
            ("run_command", "npm pull unknown-package", "error 404", "failure"),
            ("run_command", "install unknown-package", "error 404", "failure"),
        ]
        for i, (action, inp, out, status) in enumerate(actions):
            events.append(create_event(sid, i, action, inp, out, status))

    return events

def run_simulation(scenario):
    all_events = []
    
    # Let's generate a mix if 'all', else specific + some background noise
    if scenario == 'all':
        for s in ['normal', 'loop', 'drift', 'failure']:
            all_events.extend(generate_scenario_events(s))
    else:
        all_events.extend(generate_scenario_events(scenario))
        # Add a normal session to interleave
        all_events.extend(generate_scenario_events("normal"))

    # Intentional duplicate bursts
    duplicated = []
    for e in all_events:
        duplicated.append(e)
        if random.random() < 0.2: # 20% chance to duplicate event
            dup_e = dict(e)
            duplicated.append(dup_e)
            
    # Intentional out-of-order execution (shuffle slightly)
    # We will shuffle the array elements but roughly keep them in order
    def slightly_shuffle(lst):
        for i in range(len(lst)):
            if random.random() < 0.3 and i < len(lst) - 1:
                lst[i], lst[i+1] = lst[i+1], lst[i]
        return lst
    
    final_events = slightly_shuffle(duplicated)

    print(f"Emitting {len(final_events)} events...")
    for ev in final_events:
        post_event(ev)
        time.sleep(random.uniform(0.01, 0.1)) # Random delay between events

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--scenario", type=str, default="all", choices=["normal", "loop", "drift", "failure", "all"])
    args = parser.parse_args()
    
    run_simulation(args.scenario)
    print("Simulation complete.")

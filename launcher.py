import subprocess
import webbrowser
import time
import os
import sys

def launch():
    print("Starting Interior Designer Server...")
    
    # Start the flask server as a subprocess
    server_process = subprocess.Popen([sys.executable, "server.py"])
    
    # Wait a moment for server to start
    time.sleep(2)
    
    print("Opening Browser...")
    webbrowser.open("http://127.0.0.1:5000")
    
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nStopping server...")
        server_process.terminate()

if __name__ == "__main__":
    launch()

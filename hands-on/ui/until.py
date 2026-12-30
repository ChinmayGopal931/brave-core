import time
def until(f,secs=20,every=.3):
    end=time.time()+secs
    while time.time()<end:
        try:
            r=f()
            if r: return r
        except Exception: pass
        time.sleep(every)
    return None

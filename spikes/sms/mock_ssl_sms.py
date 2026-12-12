import math

def calculate_sms_segments(text):
    """
    GSM 7-bit (mostly ASCII): 160 chars per segment.
    UCS-2 (Unicode/Bangla): 70 chars per segment.
    """
    # Simple check: if text contains any non-ASCII characters, use UCS-2 limit
    if any(ord(c) > 127 for c in text):
        limit = 70
    else:
        limit = 160
    
    return math.ceil(len(text) / limit)

def mock_send_sms(to, text, sender_id):
    """
    Mock sending SMS via SSL Wireless.
    """
    segments = calculate_sms_segments(text)
    print(f"Mock: Sending to {to}")
    print(f"Message: {text}")
    print(f"Sender ID: {sender_id}")
    print(f"Total segments: {segments}")
    # Simulate API response
    return {"status": "success", "sms_id": "mock_id_12345", "segments": segments}

def handle_delivery_report(payload):
    """
    Mock delivery report callback handler.
    """
    sms_id = payload.get("sms_id")
    status = payload.get("status")
    print(f"DLR received for {sms_id}: {status}")
    return {"status": "ok"}

if __name__ == "__main__":
    bangla_text = "আপনার ইভেন্ট সফলভাবে সম্পন্ন হয়েছে।"
    result = mock_send_sms("017xxxxxxxx", bangla_text, "EventPortal")
    print(result)
    
    # Simulate a DLR callback
    dlr_payload = {"sms_id": "mock_id_12345", "status": "DELIVERED"}
    handle_delivery_report(dlr_payload)

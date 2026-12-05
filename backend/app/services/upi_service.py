import io
import base64
import urllib.parse
from typing import Dict
import qrcode


def generate_upi_payment_link(
    upi_id: str,
    payee_name: str,
    amount: float,
    transaction_note: str,
    transaction_ref: str
) -> str:
    """Generate standard NPCI-compliant UPI deep link."""
    params = {
        "pa": upi_id,
        "pn": payee_name,
        "am": f"{amount:.2f}",
        "cu": "INR",
        "tn": transaction_note,
        "tr": transaction_ref
    }
    return f"upi://pay?{urllib.parse.urlencode(params)}"


def generate_upi_qr_data_uri(upi_url: str) -> str:
    """Generate base64 Data URI PNG QR code from UPI URL."""
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(upi_url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#0F172A", back_color="#FFFFFF")
    
    buffered = io.BytesIO()
    img.save(buffered, format="PNG")
    img_str = base64.b64encode(buffered.getvalue()).decode("utf-8")
    return f"data:image/png;base64,{img_str}"

from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import os

# NOTE: Requires a Bengali font file (e.g., Kalpurush.ttf)
FONT_PATH = "BengaliFont.ttf"

def create_certificate(output_filename, text):
    c = canvas.Canvas(output_filename)
    
    # Try to register the font if it exists
    if os.path.exists(FONT_PATH):
        try:
            pdfmetrics.registerFont(TTFont('Bengali', FONT_PATH))
            c.setFont('Bengali', 20)
            print("Using embedded Bengali font.")
        except Exception as e:
            print(f"Warning: Could not load font {FONT_PATH}: {e}")
            c.setFont('Helvetica', 20)
    else:
        print(f"Warning: Font file {FONT_PATH} not found. Falling back to Helvetica (Bengali will not render correctly).")
        c.setFont('Helvetica', 20)
        
    c.drawString(100, 750, text)
    c.save()
    print(f"PDF generated: {output_filename}")

if __name__ == "__main__":
    # Sample Bangla text
    bangla_text = "ইভেন্ট সার্টিফিকেট" 
    create_certificate("certificate.pdf", bangla_text)

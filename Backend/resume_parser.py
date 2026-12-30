import io
from pypdf import PdfReader
from docx import Document

def extract_text_from_file(file_bytes:bytes,filename:str)->str:
    ext = filename.lower().split(".")[-1]
    text = ""
    if ext == "pdf":
        reader = PdfReader(io.BytesIO(file_bytes))
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + "\n"
    elif ext == "docx":
        doc = Document(io.BytesIO(file_bytes))
        text = "\n".join([para.text for para in doc.paragraphs])
    elif ext == "tex":
        text = file_bytes.decode("utf-8",error="ignore")
    else:
        raise ValueError("Uploded only Pdf or Docx Files.")
    
    return text.strip()
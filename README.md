# 🚀 ATSPro — AI Resume Analyzer & ATS-Safe Builder

**ATSPro** is a full-stack AI-powered web application that helps job seekers analyze their resumes against real ATS criteria, import & edit existing resumes into clean A4 ATS-safe templates, and discover live matched jobs & internships.

---

## 🌐 Live Demo
* **Frontend (Vercel):** [https://ats-pro-ai-resume-analyzer-frontend.vercel.app](https://ats-pro-ai-resume-analyzer-frontend.vercel.app)
* **Backend API (Render):** [https://ats-pro-ai-resume-analyzer.onrender.com/docs](https://ats-pro-ai-resume-analyzer.onrender.com/docs)

---

## ✨ Key Features
* **AI + ML ATS Analyzer:** Upload any PDF or DOCX resume to get a real compatibility score using **TF-IDF Cosine Similarity** (`scikit-learn`) combined with **Google Gemini AI** deep qualitative feedback.
* **Import & Edit in Builder:** Automatically extracts structured fields (Name, Contact, Summary, Skills, Experience, Projects, Education, Certifications) from an uploaded resume using Gemini AI JSON mode into an interactive builder.
* **ATS-Safe A4 Export:** Download crisp, selectable **A4 PDF** and **DOCX** resumes with clean Font Awesome vector contact icons (no broken Unicode characters for ATS parsers).
* **Live Job & Internship Search:** Integrated with **RapidAPI JSearch** to fetch real-time job openings matching your target role and location with direct apply links.
* **Modular Architecture:** Clean separation between frontend (`HTML`, `CSS`, `JavaScript`) and backend (`FastAPI`, `Python`).

---

## 🛠️ Tech Stack
* **Frontend:** HTML5, CSS3, Vanilla JavaScript, Tailwind CSS, Font Awesome
* **Backend:** Python, FastAPI, Uvicorn, Pydantic
* **AI / ML & Parsing:** Google Gemini API (`google-genai`), `scikit-learn` (`TfidfVectorizer`), `pypdf`, `python-docx`
* **External APIs:** RapidAPI (JSearch)
* **Deployment:** Vercel (Frontend) & Render (Backend)

---

## 📂 Project Structure
```text
ATS-PRO-AI-RESUME-ANALYZER/
├── Backend/
│   ├── main.py              # FastAPI routes & API endpoints
│   ├── ats_engine.py        # Gemini AI & TF-IDF scoring engine
│   └── requirements.txt     # Python dependencies
├── frontend/
│   ├── index.html           # Main UI layout
│   ├── style.css            # Styling & A4 print layout
│   └── script.js            # API integration & builder logic
└── README.md

# 🚀 ATSPro — AI Resume Analyzer & ATS-Safe Builder

**ATSPro** is a full-stack, SaaS-grade AI-powered web application that helps job seekers analyze their resumes using a hybrid MNC-level ATS scoring engine, manage saved resumes and score histories securely, export clean A4 ATS-safe resumes, and discover live jobs & direct startup openings.

---

## 🌐 Live Demo
- **Frontend (Vercel):** [https://ats-pro-ai-resume-analyzer-frontend.vercel.app](https://ats-pro-ai-resume-analyzer-frontend.vercel.app)
- **Backend API (Render):** [https://ats-pro-ai-resume-analyzer.onrender.com/docs](https://ats-pro-ai-resume-analyzer.onrender.com/docs)

---

## ✨ Key Features

### 🧠 Hybrid MNC ATS Scoring Engine
- **Enterprise-Grade Accuracy:** Combines a **deterministic rule-based engine (85 pts)** with **Google Gemini AI relevance evaluation (15 pts)** for consistent, realistic scoring:
  - **Keyword & Skill Match:** `35 pts`
  - **Impact & Quantification Metrics:** `20 pts`
  - **Formatting & Parseability:** `15 pts`
  - **Length & Readability:** `15 pts`
  - **Role Relevance & Clarity (AI):** `15 pts`
- **Actionable Feedback:** Returns detected role, matched & missing keywords, strengths, and concrete improvements.
- **Additional AI Career Tools:** Includes **GitHub Repo Proof-Check**, **AI-Slop & Buzzword Detector**, **ATS Parser X-Ray View**, **Recruiter 6-Second Heat-Check**, and **Interview Trap Detector**.

### 🔐 Authentication & User Security
- **Firebase Auth:** Supports both **Google Sign-In** and **Email/Password** authentication with `requireAuth()` access guards.
- **Enhanced Login UX:** Includes **Email Auto-Fill** (`localStorage`), **Show/Hide Password Toggle** (with native Edge reveal icon fix), and **human-friendly error messages**.
- **User Data Isolation:** Secured with **Cloud Firestore Security Rules** so every user can only read/write their own saved resumes and ATS score history.

### 👤 3-Tab "My Profile" Dashboard
- **My Profile:** Displays user details and quick stats (total saved resumes & total ATS checks).
- **My ATS Scores:** Tracks score history with **resume names**, detected roles, dates, and individual **delete** options.
- **My Resumes:** Full CRUD support — save directly from either the **Resume Builder** or the **ATS Checker** (parsed via AI), **View / Edit** back in the builder, and delete via a **custom confirmation modal**.

### 📄 ATS-Safe Resume Builder & Export
- **Multiple ATS Templates:** Switch between **Classic**, **Modern**, and **Compact** layouts with live preview.
- **Crisp A4 Export:** Download selectable **A4 PDF** and **DOCX** files free of broken Unicode symbols.

### 💼 Live Job Search & Direct Startup Boards
- **Live Listings:** Integrated with **RapidAPI JSearch** for real-time role and location matched openings with direct apply links.
- **Direct Startup Job Boards:** Role-matched 1-click links to **Wellfound**, **Y Combinator (Work at a Startup)**, **Cutshort**, and **Instahyre**.
- **AI Referral DM Generator:** Drafts tailored LinkedIn DMs and cold emails for any job listing.

---

## 🛠️ Tech Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript, Tailwind CSS, Font Awesome
- **Backend:** Python, FastAPI, Uvicorn, Pydantic
- **Database & Auth:** Firebase v11.1.0 (Authentication & Cloud Firestore)
- **AI / ML & Parsing:** Google Gemini API (`google-genai`), Hybrid Rule-Based ATS Scorer, `pypdf`, `python-docx`
- **External APIs:** RapidAPI (JSearch), GitHub Public API
- **Deployment:** Vercel (Frontend) & Render (Backend)

---

## 📂 Project Structure
```text
ATS-PRO-AI-RESUME-ANALYZER/
├── Backend/
│   ├── main.py              # FastAPI routes, hybrid MNC scorer & API endpoints
│   ├── ats_engine.py        # Gemini AI analysis & career tools engine
│   └── requirements.txt     # Python dependencies
├── frontend/
│   ├── index.html           # Main UI layout, 3-tab profile & custom modals
│   ├── style.css            # Styling, A4 print layout & browser overrides
│   ├── script.js            # API integration, builder logic & startup boards
│   └── auth.js              # Firebase Auth, Firestore CRUD & login UX
└── README.md
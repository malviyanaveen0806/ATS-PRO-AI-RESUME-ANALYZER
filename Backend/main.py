from fastapi import FastAPI , UploadFile,File,Form,HTTPException
from fastapi.middleware.cors import CORSMiddleware
from resume_parser import extract_text_from_file
from ats_engine import analyze_resume_with_ai
from job_matcher import fetch_live_jobs

app = FastAPI(title="ATSPro Real-World API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"]
    
)

@app.get("/")
def home():
    return {"status":"ATSPro Backend Running"}

@app.post("/api/analyze-resume")
async def analyze_resume(
    file:UploadFile = File(...),
    job_description: str = Form("")
):
    try:
        file_bytes = await file.read()
        resume_text = extract_text_from_file(file_bytes,file.filename)
        if not resume_text:
            raise HTTPException(status_code=400,detail = "Resume se text extract nahi ho paya")
        analysis  = analyze_resume_with_ai(resume_text,job_description)
        return {"success":True,"analysis":analysis,"extracted_text": resume_text}
    except Exception as e:
        raise HTTPException(status_code=500,detail=str(e))
    

@app.get("/api/jobs")
def get_matching_jobs(role: str, location: str = "India", job_type: str = "all"):
    jobs = fetch_live_jobs(role=role, location=location, job_type=job_type)
    return {"success": True, "count": len(jobs), "jobs": jobs}
    

from pydantic import BaseModel

class ReferralRequest(BaseModel):
    company: str
    role: str
    skills: str = ""

@app.post("/api/generate-referral")
def generate_referral_dm(req: ReferralRequest):
    from ats_engine import client
    from google.genai import types
    import json

    prompt = f"""
    Write a short, crisp LinkedIn referral request DM (under 300 characters) and a concise cold email (under 90 words)
    for the role "{req.role}" at "{req.company}".
    Candidate's top skills: {req.skills or "Python, SQL, Full-Stack Development"}.

    Return ONLY valid JSON:
    {{
      "linkedin_dm": "...",
      "cold_email_subject": "...",
      "cold_email_body": "..."
    }}
    """
    for model_name in ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.0-flash"]:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(response_mime_type="application/json")
            )
            return {"success": True, "messages": json.loads(response.text)}
        except Exception:
            continue

    return {
        "success": True,
        "messages": {
            "linkedin_dm": f"Hi! I saw the {req.role} opening at {req.company}. With experience in {req.skills or 'Python & Web Dev'}, I'd love to be considered. Could you share a referral?",
            "cold_email_subject": f"Application / Referral Request: {req.role} at {req.company}",
            "cold_email_body": f"Hi,\n\nI recently came across the {req.role} role at {req.company} and would love to apply. My core skills include {req.skills or 'Python, SQL, and building full-stack apps'}.\n\nI've attached my resume for your review. Would you be open to a quick referral?\n\nBest regards"
        }
    }
    

class TrapDetectorRequest(BaseModel):
    resume_text: str
    target_role: str = "Software / AI Engineer"

@app.post("/api/interview-traps")
def detect_interview_traps(req: TrapDetectorRequest):
    from ats_engine import client
    from google.genai import types
    import json

    prompt = f"""
    You are a strict Senior Technical Interviewer at a top tech company.
    Read this candidate's resume for the role "{req.target_role}".
    Find 4 specific claims, metrics, projects, or skills on their resume where a real interviewer will try to trap or cross-question them.

    Return ONLY valid JSON with this exact format:
    {{
      "traps": [
        {{
          "resume_claim": "<exact quote or short claim/skill from their resume>",
          "trap_question": "<the tough follow-up/cross question interviewer will ask>",
          "why_asked": "<what interviewer is actually testing>",
          "how_to_answer": "<1-2 line crisp strategy to answer confidently>"
        }}
      ]
    }}

    Resume Text:
    {req.resume_text[:8000]}
    """

    for model_name in ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.0-flash"]:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(response_mime_type="application/json")
            )
            return {"success": True, "data": json.loads(response.text)}
        except Exception:
            continue

    return {
        "success": True,
        "data": {
            "traps": [
                {
                    "resume_claim": "Performance / Accuracy metrics listed on resume",
                    "trap_question": "How exactly did you measure that number, and what was your baseline before optimization?",
                    "why_asked": "To verify if the metric is real or just guessed.",
                    "how_to_answer": "State the exact tool/method you used, the before/after numbers, and the bottleneck you fixed."
                },
                {
                    "resume_claim": "Primary tech stack listed in Skills section",
                    "trap_question": "Why did you choose this framework over its main alternative for your project?",
                    "why_asked": "Tests architectural judgment, not just tutorial copying.",
                    "how_to_answer": "Give 2 clear trade-offs (e.g., speed, simplicity, deployment ease, ecosystem)."
                }
            ]
        }
    }
    
    
import requests
from typing import List

class GitHubProofRequest(BaseModel):
    github_username: str
    resume_skills: List[str]

@app.post("/api/github-proof-check")
def github_proof_check(req: GitHubProofRequest):
    username = req.github_username.strip().replace("https://github.com/", "").replace("http://github.com/", "").strip("/").split("/")[0]
    if not username:
        raise HTTPException(status_code=400, detail="Valid GitHub username zaroori hai")

    try:
        headers = {"Accept": "application/vnd.github+json", "User-Agent": "ATSPro-App"}
        resp = requests.get(f"https://api.github.com/users/{username}/repos?per_page=100&sort=updated", headers=headers, timeout=10)

        if resp.status_code == 404:
            return {"success": False, "detail": f"GitHub user '{username}' nahi mila."}
        if resp.status_code != 200:
            return {"success": False, "detail": "GitHub API limit ya temporary error. Thodi der baad try karein."}

        repos = resp.json()
        # Repo languages, names aur descriptions ek jagah collect karein
        repo_langs = set()
        repo_corpus = []
        top_repos = []

        for r in repos:
            lang = (r.get("language") or "").lower()
            name = (r.get("name") or "").lower()
            desc = (r.get("description") or "").lower()
            topics = " ".join(r.get("topics") or []).lower()

            if lang:
                repo_langs.add(lang)
            repo_corpus.append(f"{name} {desc} {topics} {lang}")

            if len(top_repos) < 5:
                top_repos.append({
                    "name": r.get("name"),
                    "language": r.get("language") or "Multi",
                    "stars": r.get("stargazers_count", 0),
                    "url": r.get("html_url")
                })

        full_text = " ".join(repo_corpus)

        verified = []
        unverified = []
        for skill in req.resume_skills:
            s = skill.strip()
            if not s:
                continue
            sl = s.lower()
            # Language ya repo text mein match check karein
            if sl in repo_langs or sl in full_text:
                verified.append(s)
            else:
                unverified.append(s)

        total = len(verified) + len(unverified)
        credibility_score = round((len(verified) / total) * 100) if total > 0 else 0

        return {
            "success": True,
            "username": username,
            "total_public_repos": len(repos),
            "credibility_score": credibility_score,
            "verified_skills": verified,
            "unverified_skills": unverified,
            "languages_detected": sorted(list(repo_langs)),
            "top_repos": top_repos
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    


import re

AI_SLOP_WORDS = {
    "spearheaded": "Led or built",
    "leveraged": "Used",
    "utilized": "Used",
    "results-driven": "Remove this fluff — show actual metrics instead",
    "dynamic professional": "Remove — state your exact role/stack",
    "detail-oriented": "Prove it via testing/code-review bullets",
    "hardworking": "Remove — recruiters expect this by default",
    "team player": "Show a specific team collaboration bullet",
    "passionate about": "Show via projects or GitHub repos",
    "synergy": "Collaboration or integration",
    "cutting-edge": "Name the exact tech (e.g., FastAPI, PyTorch)",
    "state-of-the-art": "Mention the specific model/benchmark",
    "game-changer": "State the measurable business impact",
    "delve": "Analyze or explore",
    "tapestry": "Remove — obvious AI wording",
    "robust": "Reliable, fault-tolerant, or tested",
    "seamless": "Smooth or zero-downtime",
    "fast-paced environment": "Describe the actual sprint/project pace",
    "proven track record": "Replace with a concrete number/result",
    "think outside the box": "Describe the specific problem you solved"
}

class AISlopRequest(BaseModel):
    resume_text: str

@app.post("/api/ai-slop-check")
def check_ai_slop(req: AISlopRequest):
    text = req.resume_text or ""
    lower = text.lower()
    detected = []
    total_hits = 0

    for phrase, fix in AI_SLOP_WORDS.items():
        matches = re.findall(rf"\b{re.escape(phrase)}\b", lower)
        if matches:
            count = len(matches)
            total_hits += count
            detected.append({
                "phrase": phrase,
                "count": count,
                "suggestion": fix
            })

    # Har generic phrase par realistic penalty (max 100)
    penalty = min(85, total_hits * 9)
    authenticity_score = max(15, 100 - penalty)

    if authenticity_score >= 85:
        verdict = "Sounds Natural & Human! Recruiters will trust this resume."
    elif authenticity_score >= 60:
        verdict = "Slightly Generic. Replace a few buzzwords with real numbers."
    else:
        verdict = "High AI-Slop Risk! Recruiters may spot ChatGPT-style fluff."

    return {
        "success": True,
        "authenticity_score": authenticity_score,
        "total_buzzwords": total_hits,
        "verdict": verdict,
        "detected": detected
    }
    
    
class ParseToBuilderRequest(BaseModel):
    resume_text: str

@app.post("/api/parse-to-builder")
def parse_resume_to_builder(req: ParseToBuilderRequest):
    from ats_engine import client
    from google.genai import types
    import json

    prompt = f"""
    Extract this resume text into structured JSON strictly matching this format.
    If a field is missing, return empty string "" or empty list [].
    Do NOT invent any details. Preserve original bullets (joined by \\n).

    {{
      "name": "",
      "title": "",
      "email": "",
      "phone": "",
      "location": "",
      "linkedin": "",
      "github": "",
      "summary": "",
      "skills": "comma separated skills string",
      "experience": [
        {{"role": "", "company": "", "duration": "", "bullets": "line1\\nline2"}}
      ],
      "projects": [
        {{"name": "", "tech": "", "link": "", "bullets": "line1\\nline2"}}
      ],
      "education": [
        {{"degree": "", "school": "", "year": "", "score": ""}}
      ],
      "certifications": "line1\\nline2"
    }}

    Resume Text:
    {req.resume_text[:10000]}
    """

    for model_name in ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.0-flash"]:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(response_mime_type="application/json")
            )
            return {"success": True, "resume_data": json.loads(response.text)}
        except Exception:
            continue

    raise HTTPException(status_code=500, detail="Could not parse resume into structured fields.")
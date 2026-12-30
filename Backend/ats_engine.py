import os
import re
import math
import json
from collections import Counter
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

HARD_SKILLS_DB = {
    "python", "java", "javascript", "typescript", "c++", "c", "go", "r", "sql",
    "html", "css", "tailwind", "react", "next.js", "vue", "angular", "node.js",
    "express", "django", "flask", "fastapi", "rest api", "graphql", "mongodb",
    "postgresql", "mysql", "redis", "firebase", "docker", "kubernetes", "aws",
    "azure", "gcp", "git", "github", "ci/cd", "linux", "machine learning",
    "deep learning", "nlp", "computer vision", "pytorch", "tensorflow",
    "scikit-learn", "pandas", "numpy", "matplotlib", "seaborn", "power bi",
    "tableau", "excel", "data science", "data analysis", "llm", "rag",
    "langchain", "generative ai", "prompt engineering", "dsa", "oop", "dbms"
}

SOFT_SKILLS_DB = {
    "communication", "teamwork", "leadership", "problem solving", "analytical",
    "collaboration", "time management", "adaptability", "critical thinking",
    "agile", "scrum", "mentoring", "presentation", "ownership"
}

ACTION_VERBS = {
    "developed", "built", "implemented", "optimized", "analyzed", "led",
    "designed", "engineered", "created", "deployed", "automated", "reduced",
    "increased", "improved", "architected", "integrated", "managed", "launched",
    "delivered", "resolved", "researched", "trained", "evaluated", "scaled"
}

STOP_WORDS = {
    "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for",
    "of", "with", "by", "is", "are", "was", "were", "be", "been", "as",
    "that", "this", "it", "from", "will", "have", "has", "had", "not"
}

def tokenize(text: str) -> list:
    words = re.findall(r"[a-zA-Z0-9+#\.]+", text.lower())
    return [w for w in words if w not in STOP_WORDS and len(w) > 1]

def extract_skills(text: str, skill_db: set) -> list:
    lower_text = text.lower()
    found = []
    for skill in sorted(skill_db):
        pattern = rf"(?:^|[^a-zA-Z0-9]){re.escape(skill)}(?:$|[^a-zA-Z0-9])"
        if re.search(pattern, lower_text):
            found.append(skill)
    return found

def calculate_semantic_similarity(resume_text: str, jd_text: str) -> float:
    if not jd_text.strip():
        return 0.0
    doc1, doc2 = tokenize(resume_text), tokenize(jd_text)
    if not doc1 or not doc2:
        return 0.0
    c1, c2 = Counter(doc1), Counter(doc2)
    vocab = set(c1.keys()) | set(c2.keys())
    idf = {w: math.log(3 / (1 + (1 if w in c1 else 0) + (1 if w in c2 else 0))) + 1 for w in vocab}
    v1 = {w: (c1[w] / len(doc1)) * idf[w] for w in vocab}
    v2 = {w: (c2[w] / len(doc2)) * idf[w] for w in vocab}
    dot = sum(v1[w] * v2[w] for w in vocab)
    n1 = math.sqrt(sum(v * v for v in v1.values()))
    n2 = math.sqrt(sum(v * v for v in v2.values()))
    return round((dot / (n1 * n2)) * 100, 2) if n1 and n2 else 0.0

def calculate_jobscan_score(resume_text: str, jd_text: str = "") -> dict:
    has_jd = len(jd_text.strip()) > 20
    lower_resume = resume_text.lower()
    words = resume_text.split()
    word_count = len(words)

    # 1. Hard Skills Match (40 pts)
    res_hard = extract_skills(resume_text, HARD_SKILLS_DB)
    if has_jd:
        jd_hard = extract_skills(jd_text, HARD_SKILLS_DB)
        if jd_hard:
            matched_hard = [s for s in jd_hard if s in res_hard]
            missing_hard = [s for s in jd_hard if s not in res_hard]
            hard_score = round((len(matched_hard) / len(jd_hard)) * 40)
        else:
            matched_hard, missing_hard = res_hard, []
            hard_score = min(40, len(res_hard) * 4)
    else:
        matched_hard = res_hard
        missing_hard = [s for s in ["docker", "aws", "ci/cd", "sql", "git", "rest api"] if s not in res_hard][:6]
        hard_score = min(40, round((len(res_hard) / 10) * 40))

    # 2. Soft Skills Match (10 pts)
    res_soft = extract_skills(resume_text, SOFT_SKILLS_DB)
    if has_jd:
        jd_soft = extract_skills(jd_text, SOFT_SKILLS_DB)
        if jd_soft:
            matched_soft = [s for s in jd_soft if s in res_soft]
            soft_score = round((len(matched_soft) / len(jd_soft)) * 10)
        else:
            soft_score = min(10, len(res_soft) * 3)
    else:
        soft_score = min(10, len(res_soft) * 3)

    # 3. Job Title / Semantic Match (10 pts)
    semantic_pct = calculate_semantic_similarity(resume_text, jd_text) if has_jd else None
    if has_jd and semantic_pct is not None:
        title_semantic_score = min(10, round((semantic_pct / 60) * 10))
    else:
        title_semantic_score = 7 if len(res_hard) >= 5 else 4

    # 4. Formatting & Parseability (15 pts)
    format_score = 0
    if re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}", resume_text):
        format_score += 3
    if re.search(r"(\+?\d{1,3}[\s-]?)?\d{10}", resume_text):
        format_score += 3
    if "linkedin" in lower_resume:
        format_score += 2
    if "github" in lower_resume or "portfolio" in lower_resume:
        format_score += 2
    if 250 <= word_count <= 900:
        format_score += 5
    elif 150 <= word_count < 250 or 900 < word_count <= 1200:
        format_score += 3

    # 5. Measurable Impact & Action Verbs (15 pts)
    metrics = re.findall(r"(\d+%|\d+\+|\d+x|₹\d+|\$\d+|\b\d+\s*(users|projects|apis|ms|hours|days))", resume_text, re.I)
    verbs_found = [v for v in ACTION_VERBS if re.search(rf"\b{v}\b", lower_resume)]
    metric_pts = min(8, len(metrics) * 2)
    verb_pts = min(7, len(verbs_found))
    impact_score = metric_pts + verb_pts

    # 6. Essential Sections (10 pts)
    sec_score = 0
    for pattern in [r"\b(summary|objective|profile)\b", r"\b(skills|technologies)\b",
                    r"\b(experience|internship|projects)\b", r"\b(education|b\.tech|degree|university)\b"]:
        if re.search(pattern, lower_resume):
            sec_score += 2.5
    sec_score = round(sec_score)

    total_score = min(100, hard_score + soft_score + title_semantic_score + format_score + impact_score + sec_score)

    return {
        "overall_score": total_score,
        "ml_semantic_match_score": semantic_pct,
        "extracted_skills": [s.title() for s in matched_hard],
        "missing_keywords": [s.title() for s in missing_hard],
        "score_breakdown": {
            "hard_skills": f"{hard_score}/40",
            "soft_skills": f"{soft_score}/10",
            "semantic_match": f"{title_semantic_score}/10",
            "formatting": f"{format_score}/15",
            "impact_and_verbs": f"{impact_score}/15",
            "sections": f"{sec_score}/10"
        }
    }

def analyze_resume_with_ai(resume_text: str, jd_text: str = "") -> dict:
    # Step 1: Accurate Deterministic Jobscan Score
    scored = calculate_jobscan_score(resume_text, jd_text)

    # Step 2: Gemini sirf Role, Strengths & Actionable Tips ke liye (Score override nahi karega)
    prompt = f"""
    You are a Technical Recruiter. Based on this resume (whose exact ATS score is {scored['overall_score']}/100),
    return ONLY valid JSON with:
    {{
      "detected_role": "<short clean job title, e.g., Python Developer / AI Engineer>",
      "strengths": ["specific strength 1", "specific strength 2", "specific strength 3"],
      "improvements": ["specific actionable fix 1", "specific actionable fix 2", "specific actionable fix 3"],
      "summary_verdict": "<2-line direct verdict>"
    }}

    Resume:
    {resume_text[:8000]}
    {"Job Description: " + jd_text[:4000] if jd_text.strip() else ""}
    """

    models_to_try = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.0-flash"]
    ai_data = {
        "detected_role": "Software Developer",
        "strengths": ["Clean readable resume structure"],
        "improvements": ["Add more measurable metrics and JD-specific hard skills"],
        "summary_verdict": f"Exact ATS Match Score is {scored['overall_score']}/100."
    }

    for model_name in models_to_try:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(response_mime_type="application/json")
            )
            ai_data = json.loads(response.text)
            break
        except Exception:
            continue

    return {**scored, **ai_data}
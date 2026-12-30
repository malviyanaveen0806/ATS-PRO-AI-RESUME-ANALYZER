import os
import re
import requests
from urllib.parse import quote_plus
from dotenv import load_dotenv

load_dotenv()

def clean_role_query(role: str) -> str:
    if "/" in role:
        role = role.split("/")[-1].strip()
    role = re.sub(r"\b(student|fresher|aspiring|entry[- ]level|and|or)\b", " ", role, flags=re.I)
    role = re.sub(r"\s+", " ", role).strip()
    return role or "Software Developer"

def build_company_career_links(role: str, location: str, job_type: str) -> list:
    """Google, Microsoft, Amazon, Accenture, TCS, etc. ke official career portal links."""
    search_term = f"{role} intern" if job_type == "internship" else role
    q = quote_plus(search_term)
    loc = quote_plus(location)
    role_only = quote_plus(role)

    return [
        {
            "title": f"{search_term} at Google",
            "company": "Google Careers",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": f"https://www.google.com/about/careers/applications/jobs/results/?q={q}&location={loc}",
            "posted_at": "Official Portal"
        },
        {
            "title": f"{search_term} at Microsoft",
            "company": "Microsoft Careers",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": f"https://jobs.careers.microsoft.com/global/en/search?q={q}&lc={loc}",
            "posted_at": "Official Portal"
        },
        {
            "title": f"{search_term} at Amazon",
            "company": "Amazon Jobs",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": f"https://www.amazon.jobs/en/search?base_query={q}&loc_query={loc}",
            "posted_at": "Official Portal"
        },
        {
            "title": f"{search_term} at Accenture",
            "company": "Accenture Careers",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": f"https://www.accenture.com/in-en/careers/jobsearch?jk={role_only}",
            "posted_at": "Official Portal"
        },
        {
            "title": f"{search_term} at TCS / iBegin",
            "company": "TCS Careers",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": "https://ibegin.tcs.com/iBegin/jobs/search",
            "posted_at": "Official Portal"
        },
        {
            "title": f"{search_term} at Infosys",
            "company": "Infosys Careers",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": f"https://career.infosys.com/joblist?keyword={role_only}",
            "posted_at": "Official Portal"
        },
        {
            "title": f"{search_term} at Wipro",
            "company": "Wipro Careers",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": f"https://careers.wipro.com/careers-home/jobs?keywords={role_only}&location={loc}",
            "posted_at": "Official Portal"
        }
    ]

def build_direct_apply_fallbacks(role: str, location: str, job_type: str) -> list:
    """Major job portals (LinkedIn, Internshala, Naukri, Unstop)."""
    q = quote_plus(f"{role} internship" if job_type == "internship" else role)
    loc = quote_plus(location)
    slug = re.sub(r"[^a-z0-9]+", "-", role.lower()).strip("-")

    return [
        {
            "title": f"{role} {'Internships' if job_type == 'internship' else 'Jobs'} on LinkedIn",
            "company": "LinkedIn Live Listings",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": f"https://www.linkedin.com/jobs/search/?keywords={q}&location={loc}",
            "posted_at": "Live"
        },
        {
            "title": f"{role} {'Internships' if job_type == 'internship' else 'Fresher Jobs'} on Internshala",
            "company": "Internshala",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": f"https://internshala.com/{'internships' if job_type == 'internship' else 'fresher-jobs'}/keywords-{slug}/",
            "posted_at": "Live"
        },
        {
            "title": f"{role} Jobs on Naukri.com",
            "company": "Naukri.com",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": f"https://www.naukri.com/{slug}-jobs-in-{location.lower()}",
            "posted_at": "Live"
        },
        {
            "title": f"{role} Opportunities on Unstop",
            "company": "Unstop",
            "location": location,
            "type": "INTERNSHIP" if job_type == "internship" else "FULLTIME",
            "apply_link": f"https://unstop.com/{'internships' if job_type == 'internship' else 'jobs'}?searchTerm={q}",
            "posted_at": "Live"
        }
    ]

def fetch_live_jobs(role: str, location: str = "India", job_type: str = "all") -> list:
    clean_role = clean_role_query(role)
    results = []

    # 1. RapidAPI JSearch se live jobs (agar key valid ho)
    api_key = os.getenv("RAPIDAPI_KEY")
    if api_key:
        try:
            query = f"{clean_role} internship in {location}" if job_type == "internship" else f"{clean_role} in {location}"
            url = "https://jsearch.p.rapidapi.com/search"
            headers = {
                "X-RapidAPI-Key": api_key,
                "X-RapidAPI-Host": "jsearch.p.rapidapi.com"
            }
            params = {"query": query, "page": "1", "num_pages": "1"}
            response = requests.get(url, headers=headers, params=params, timeout=8)
            if response.status_code == 200:
                data = response.json().get("data", [])
                for item in data[:6]:
                    results.append({
                        "title": item.get("job_title"),
                        "company": item.get("employer_name"),
                        "location": item.get("job_city") or item.get("job_country") or location,
                        "type": item.get("job_employment_type"),
                        "apply_link": item.get("job_apply_link"),
                        "posted_at": (item.get("job_posted_at_datetime_utc") or "")[:10]
                    })
        except Exception as e:
            print("JSearch Exception:", e)

    # 2. Top Companies Official Career Portals (Google, Microsoft, Amazon, Accenture, TCS, Infosys, Wipro)
    results.extend(build_company_career_links(clean_role, location, job_type))

    # 3. Agar JSearch se live jobs nahi aayi, toh major job portals bhi add karein
    if len([r for r in results if r["posted_at"] != "Official Portal"]) == 0:
        results.extend(build_direct_apply_fallbacks(clean_role, location, job_type))

    return results
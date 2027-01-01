// =========================================================================
// BACKEND API CONNECTION (Change URL here after deploying to Render)
// =========================================================================
const API_BASE_URL = "https://ats-pro-ai-resume-analyzer.onrender.com";

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

let currentUploadedFile = null;
let resumeState = {
  name: '', title: '', email: '', phone: '', location: '', linkedin: '', github: '',
  summary: '', skills: '', experience: [], projects: [], education: [], certifications: ''
};

let currentTemplate = 'classic';
function changeTemplate(templateName) {
  currentTemplate = templateName;
  renderResumePreview();
  showToast(`Switched to ${templateName.toUpperCase()} ATS template!`, 'info');
}

// File Selection & Drag/Drop
const dropZone = document.getElementById('drop-zone');
dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('border-indigo-500'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-indigo-500'));
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('border-indigo-500');
  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
    setSelectedFile(e.dataTransfer.files[0]);
  }
});

function handleFileSelect(e) {
  if (e.target.files && e.target.files[0]) {
    setSelectedFile(e.target.files[0]);
  }
}

function setSelectedFile(file) {
  currentUploadedFile = file;
  document.getElementById('upload-filename').textContent = file.name;
  document.getElementById('upload-wordcount').textContent = `${Math.round(file.size / 1024)} KB`;
  document.getElementById('upload-status').classList.remove('hidden');
  showToast(`Selected: ${file.name}. Ready to analyze!`, 'success');
}

function sendBuiltResumeToATS(switchToTabFlag = true) {
  if (!requireAuth('send your resume to ATS Checker')) return;
  const text = getBuiltResumePlainText();
  document.getElementById('ats-resume-text').value = text;
  const blob = new Blob([text], { type: 'text/plain' });
  currentUploadedFile = new File([blob], 'Built_Resume_ATS.txt', { type: 'text/plain' });
  setSelectedFile(currentUploadedFile);
  if (switchToTabFlag) switchTab('analyzer');
}

// Recruiter 6-Second Heat-Check
let heatCheckActive = false;
function toggleHeatCheck() {
  const preview = document.getElementById('resume-preview');
  const btn = document.getElementById('heat-check-btn');
  if (!preview || !btn) return;

  heatCheckActive = !heatCheckActive;
  preview.classList.toggle('heat-check-on', heatCheckActive);

  if (heatCheckActive) {
    preview.querySelectorAll('li, p').forEach(el => {
      if (!el.dataset.originalHtml) {
        el.dataset.originalHtml = el.innerHTML;
      }
      el.innerHTML = el.dataset.originalHtml.replace(
        /(\d+(?:\.\d+)?%|\d+\+|₹\d+|\$\d+|\b20\d{2}\b)/g,
        '<span class="heat-highlight font-bold text-slate-900">$1</span>'
      );
    });
    btn.innerHTML = '<i class="fa-solid fa-eye-slash mr-1"></i> Exit Eye Scan';
    btn.classList.replace('bg-amber-50', 'bg-amber-500');
    btn.classList.replace('text-amber-800', 'text-white');
    showToast('Recruiter 6-Second Heat-Check ON! Yellow = scanned first.', 'info');
  } else {
    preview.querySelectorAll('li, p').forEach(el => {
      if (el.dataset.originalHtml) {
        el.innerHTML = el.dataset.originalHtml;
        delete el.dataset.originalHtml;
      }
    });
    btn.innerHTML = '<i class="fa-solid fa-eye mr-1"></i> 6-Sec Eye Scan';
    btn.classList.replace('bg-amber-500', 'bg-amber-50');
    btn.classList.remove('text-white');
    btn.classList.add('text-amber-800');
  }
}

// Auto-Extract GitHub Username from Resume Text
function autoFillGitHubFromText(text) {
  if (!text) return null;
  const cleaned = text.replace(/-\s*\n\s*/g, '-').replace(/\s+/g, ' ');
  const match = cleaned.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9-]+)/i);

  if (match && match[1]) {
    const username = match[1].trim();
    const input = document.getElementById('github-username-input');
    if (input) {
      input.value = username;
      showToast(`GitHub detected: @${username}`, 'info');
      return username;
    }
  }
  console.log('GitHub link not found in text:', cleaned.slice(0, 300));
  return null;
}

// MAIN BACKEND CALL: POST /api/analyze-resume
async function runBackendATSAnalysis() {
  if (!requireAuth('run ATS analysis')) return;
  const btn = document.getElementById('analyze-btn');
  const jdText = document.getElementById('ats-jd-text').value.trim();
  const pastedText = document.getElementById('ats-resume-text').value.trim();

  let fileToSend = currentUploadedFile;
  if (!fileToSend && pastedText.length > 20) {
    fileToSend = new File([new Blob([pastedText], { type: 'text/plain' })], 'pasted_resume.txt', { type: 'text/plain' });
  }
  if (!fileToSend) {
    showToast('Please upload a PDF/DOCX/TXT resume first!', 'error');
    return;
  }

  const formData = new FormData();
  formData.append('file', fileToSend);
  formData.append('job_description', jdText);

  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Analyzing with AI + ML Backend...';
  console.log('Sending request to:', `${API_BASE_URL}/api/analyze-resume`);

  try {
    const response = await fetch(`${API_BASE_URL}/api/analyze-resume`, {
      method: 'POST',
      body: formData
    });
    const data = await response.json();
    console.log('Backend Response:', data);

    if (!response.ok || !data.success) {
      throw new Error(data.detail || 'Backend analysis failed');
    }

    renderATSResults(data.analysis);
    window.lastParsedResumeText = data.extracted_text || document.getElementById('ats-resume-text')?.value || getBuiltResumePlainText();
    const resumeTextForGit = data.extracted_text || document.getElementById('ats-resume-text')?.value || getBuiltResumePlainText();
    const detectedGitUser = autoFillGitHubFromText(resumeTextForGit);
    if (detectedGitUser) {
      runGitHubProofCheck();
    }
    showToast('AI + ML Analysis Complete!', 'success');
     
    console.log("DEBUG:", { hasFunction: typeof window.saveATSHistory, user: window.currentUser, score: data.analysis?.overall_score });
    
    if (typeof window.saveATSHistory === "function") {
      const analysis = data.analysis || {};
      const roleToSave = analysis.detected_role || document.getElementById("detected-role-label")?.innerText || "Software Developer";
      const scoreToSave = analysis.overall_score ?? 0;
      const resumeNameToSave = fileToSend?.name || resumeState.name || "Uploaded Resume";
      window.saveATSHistory(scoreToSave, roleToSave, resumeTextForGit, resumeNameToSave);
    }
    
  } catch (err) {
    console.error('ATS Error:', err);
    showToast(`Error: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-magnifying-glass-chart"></i> Run Real AI + ML ATS Analysis';
  }
}

function renderATSResults(result) {
  const score = Number(result.overall_score || 0);
  const arc = document.getElementById('ats-gauge-arc');
  const circumference = 326.72;
  arc.style.strokeDashoffset = circumference - (score / 100) * circumference;

  let color = '#10b981', badgeBg = 'bg-emerald-50 text-emerald-700', label = 'Strong / Interview Ready';
  if (score < 60) { color = '#f43f5e'; badgeBg = 'bg-rose-50 text-rose-700'; label = 'Needs Improvement'; }
  else if (score < 80) { color = '#f59e0b'; badgeBg = 'bg-amber-50 text-amber-700'; label = 'Good, Can Improve'; }

  arc.style.stroke = color;
  document.getElementById('ats-score-value').textContent = score;
  const badge = document.getElementById('ats-verdict-badge');
  badge.className = `inline-flex items-center px-3 py-1 rounded-full text-xs font-bold mb-2 ${badgeBg}`;
  badge.textContent = label;

  document.getElementById('ats-verdict-title').textContent = result.detected_role || 'Resume Analyzed';
  document.getElementById('ats-verdict-desc').textContent = result.summary_verdict || '';

  if (result.ml_semantic_match_score !== undefined && result.ml_semantic_match_score !== null) {
    document.getElementById('ml-similarity-wrap').classList.remove('hidden');
    document.getElementById('ml-similarity-score').textContent = `${result.ml_semantic_match_score}%`;
  }

  const skills = result.extracted_skills || [];
  document.getElementById('matched-count').textContent = skills.length;
  document.getElementById('matched-keywords').innerHTML = skills.length
    ? skills.map(s => `<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">${escapeHtml(s)}</span>`).join('')
    : '<span class="text-xs text-slate-400">None found</span>';

  const missing = result.missing_keywords || [];
  document.getElementById('missing-count').textContent = missing.length;
  document.getElementById('missing-keywords').innerHTML = missing.length
    ? missing.map(s => `<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">+ ${escapeHtml(s)}</span>`).join('')
    : '<span class="text-xs text-emerald-600 font-semibold">Great coverage!</span>';

  const strengths = result.strengths || [];
  document.getElementById('ats-strengths').innerHTML = strengths.length
    ? strengths.map(pt => `<li class="flex items-start gap-2"><i class="fa-solid fa-check text-emerald-600 mt-1"></i><span>${escapeHtml(pt)}</span></li>`).join('')
    : '<li class="text-xs text-slate-400">No strengths listed.</li>';

  const imps = result.improvements || [];
  document.getElementById('ats-improvements').innerHTML = imps.length
    ? imps.map(pt => `<li class="flex items-start gap-2"><i class="fa-solid fa-circle-arrow-right text-indigo-600 mt-1"></i><span>${escapeHtml(pt)}</span></li>`).join('')
    : '<li class="text-xs text-emerald-600 font-semibold">No major fixes needed!</li>';
}

// LIVE JOBS CALL: GET /api/jobs
function manualFetchJobs() {
  if (!requireAuth('search live jobs')) return;
  const role = document.getElementById('job-role-input').value.trim() || 'Software Developer';
  const location = document.getElementById('job-location-input').value.trim() || 'India';
  const jobType = document.getElementById('job-type-select').value;
  document.getElementById('detected-role-label').textContent = role;
  fetchLiveJobsFromBackend(role, location, jobType);
}

// Direct Startup Job Boards (Role-matched links)
function renderStartupBoardLinks(role, location = 'India') {
  const container = document.getElementById('startup-boards-bar');
  if (!container) return;

  const q = encodeURIComponent(role || 'Software Developer');
  const loc = encodeURIComponent(location || 'India');

  const boards = [
    {
      name: 'Wellfound',
      tag: 'Startups',
      url: `https://wellfound.com/jobs?query=${q}`,
      color: 'bg-slate-900 hover:bg-slate-800 text-white'
    },
    {
      name: 'Y Combinator',
      tag: 'YC Startups',
      url: `https://www.workatastartup.com/jobs?query=${q}`,
      color: 'bg-orange-600 hover:bg-orange-700 text-white'
    },
    {
      name: 'Cutshort',
      tag: 'India Startups',
      url: `https://cutshort.io/jobs/${q.toLowerCase().replace(/%20/g, '-')}-jobs`,
      color: 'bg-indigo-600 hover:bg-indigo-700 text-white'
    },
    {
      name: 'Instahyre',
      tag: 'Tech Startups',
      url: `https://www.instahyre.com/search-jobs/?skills=${q}&location=${loc}`,
      color: 'bg-emerald-600 hover:bg-emerald-700 text-white'
    }
  ];

  container.innerHTML = `
    <div class="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 mb-4">
      <p class="text-xs font-bold text-indigo-900 mb-2.5">
        <i class="fa-solid fa-rocket text-indigo-600 mr-1.5"></i>
        Direct Startup Jobs for "${escapeHtml(role)}"
      </p>
      <div class="flex flex-wrap gap-2">
        ${boards.map(b => `
          <a href="${escapeAttr(b.url)}" target="_blank" rel="noopener noreferrer"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-sm ${b.color}">
            ${escapeHtml(b.name)}
            <span class="opacity-80 font-normal text-[10px]">• ${escapeHtml(b.tag)}</span>
            <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
          </a>
        `).join('')}
      </div>
    </div>
  `;
}


async function fetchLiveJobsFromBackend(role, location = 'India', jobType = 'all') {
  renderStartupBoardLinks(role, location);
  const container = document.getElementById('live-jobs-container');
  container.innerHTML = `<div class="col-span-2 p-8 text-center text-sm text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Fetching live jobs for "${escapeHtml(role)}"...</div>`;

  try {
    const url = `${API_BASE_URL}/api/jobs?role=${encodeURIComponent(role)}&location=${encodeURIComponent(location)}&job_type=${encodeURIComponent(jobType)}`;
    const response = await fetch(url);
    const data = await response.json();
    console.log('Jobs Response:', data);
    
    if (!response.ok || !data.success) throw new Error('Failed to fetch jobs');
    renderLiveJobCards(data.jobs || []);
  } catch (err) {
    console.error('Job Fetch Error:', err);
    container.innerHTML = `<div class="col-span-2 p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">Could not load live jobs. Check that FastAPI backend &amp; RAPIDAPI_KEY are configured.</div>`;
  }
}

function renderLiveJobCards(jobs) {
  const container = document.getElementById('live-jobs-container');
  if (!jobs.length) {
    container.innerHTML = `<div class="col-span-2 bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">No live jobs found for this search. Try another role or location.</div>`;
    return;
  }

  container.innerHTML = jobs.map(job => `
    <div class="bg-white border border-slate-200 hover:border-indigo-400 rounded-2xl p-5 shadow-sm flex flex-col justify-between transition">
      <div>
        <h4 class="text-base font-bold text-slate-900">${escapeHtml(job.title || 'Role')}</h4>
        <p class="text-xs font-semibold text-indigo-700 mt-1">${escapeHtml(job.company || 'Company')}</p>
        <p class="text-xs text-slate-500 mt-1.5">
          <i class="fa-solid fa-location-dot mr-1"></i>${escapeHtml(job.location || 'Remote')}
          &nbsp;•&nbsp; ${escapeHtml(job.type || 'Full-time')}
          ${job.posted_at ? `&nbsp;•&nbsp; Posted: ${escapeHtml(job.posted_at)}` : ''}
        </p>
      </div>
      <a href="${escapeAttr(job.apply_link || '#')}" target="_blank" rel="noopener noreferrer"
        class="mt-4 inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition">
        Direct Apply <i class="fa-solid fa-arrow-up-right-from-square"></i>
      </a>
      <button onclick="draftReferralDM('${escapeAttr(job.company || 'Company')}', '${escapeAttr(job.title || 'Role')}')"
        class="mt-2 inline-flex items-center justify-center gap-2 w-full py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition">
        <i class="fa-solid fa-paper-plane"></i> Draft Referral DM
      </button>
    </div>
  `).join('');
}

// RESUME BUILDER FUNCTIONS
function loadSampleProfile() {
  resumeState = {
    name: 'Aarav Sharma',
    title: 'AI & Full-Stack Software Engineering Student',
    email: 'aarav.sharma.dev@gmail.com',
    phone: '+91 98765 43210',
    location: 'Bengaluru, India',
    linkedin: 'linkedin.com/in/aarav-sharma-dev',
    github: 'github.com/aaravsharma-ai',
    summary: 'Final-year B.Tech Computer Science student specializing in Full-Stack Web Development and Applied AI/ML. Built and deployed production web apps and NLP pipelines.',
    skills: 'Python, JavaScript, React, FastAPI, SQL, Machine Learning, Pandas, NumPy, Scikit-learn, Git, Docker',
    experience: [{
      role: 'Software Engineering Intern', company: 'TechNova Solutions', duration: 'May 2026 – Jul 2026',
      bullets: 'Developed REST APIs using FastAPI and PostgreSQL, reducing latency by 35%.\nAutomated CI/CD workflows with GitHub Actions and Docker.'
    }],
    projects: [{
      name: 'ATSPro AI Resume System', tech: 'Python, FastAPI, JS, Tailwind CSS', link: 'github.com/aaravsharma-ai/ats-pro',
      bullets: 'Built an end-to-end ATS resume scorer with PDF/DOCX parsing and live job matching.'
    }],
    education: [{ degree: 'B.Tech in Computer Science', school: 'NIT', year: '2023 – 2027', score: 'CGPA: 8.6 / 10' }],
    certifications: 'AWS Certified Cloud Practitioner\nMachine Learning Specialization – Coursera'
  };
  populateFormFromState();
  renderDynamicFormLists();
  renderResumePreview();
}

function clearResumeForm() {
  resumeState = { name: '', title: '', email: '', phone: '', location: '', linkedin: '', github: '', summary: '', skills: '', experience: [], projects: [], education: [], certifications: '' };
  populateFormFromState(); renderDynamicFormLists(); renderResumePreview();
  activeResumeDocId = null;
}

function populateFormFromState() {
  ['name','title','email','phone','location','linkedin','github','summary','skills','certifications'].forEach(k => {
    document.getElementById(`f-${k}`).value = resumeState[k];
  });
}

function syncFromForm() {
  ['name','title','email','phone','location','linkedin','github','summary','skills','certifications'].forEach(k => {
    resumeState[k] = document.getElementById(`f-${k}`).value.trim();
  });
  renderResumePreview();
}

function addExperienceItem() { resumeState.experience.push({ role: '', company: '', duration: '', bullets: '' }); renderDynamicFormLists(); }
function removeExperienceItem(i) { resumeState.experience.splice(i, 1); renderDynamicFormLists(); renderResumePreview(); }
function updateExperienceItem(i, k, v) { resumeState.experience[i][k] = v; renderResumePreview(); }
function addProjectItem() { resumeState.projects.push({ name: '', tech: '', link: '', bullets: '' }); renderDynamicFormLists(); }
function removeProjectItem(i) { resumeState.projects.splice(i, 1); renderDynamicFormLists(); renderResumePreview(); }
function updateProjectItem(i, k, v) { resumeState.projects[i][k] = v; renderResumePreview(); }
function addEducationItem() { resumeState.education.push({ degree: '', school: '', year: '', score: '' }); renderDynamicFormLists(); }
function removeEducationItem(i) { resumeState.education.splice(i, 1); renderDynamicFormLists(); renderResumePreview(); }
function updateEducationItem(i, k, v) { resumeState.education[i][k] = v; renderResumePreview(); }

function renderDynamicFormLists() {
  document.getElementById('experience-list').innerHTML = resumeState.experience.map((item, i) => `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 relative">
      <button onclick="removeExperienceItem(${i})" class="absolute top-2 right-2 text-slate-400 hover:text-rose-600 text-xs"><i class="fa-solid fa-xmark"></i></button>
      <input value="${escapeAttr(item.role)}" oninput="updateExperienceItem(${i},'role',this.value)" placeholder="Role" class="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"/>
      <div class="grid grid-cols-2 gap-2">
        <input value="${escapeAttr(item.company)}" oninput="updateExperienceItem(${i},'company',this.value)" placeholder="Company" class="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"/>
        <input value="${escapeAttr(item.duration)}" oninput="updateExperienceItem(${i},'duration',this.value)" placeholder="Duration" class="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"/>
      </div>
      <textarea rows="2" oninput="updateExperienceItem(${i},'bullets',this.value)" placeholder="Bullets (one per line)" class="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg">${escapeHtml(item.bullets)}</textarea>
    </div>`).join('');

  document.getElementById('projects-list').innerHTML = resumeState.projects.map((item, i) => `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 relative">
      <button onclick="removeProjectItem(${i})" class="absolute top-2 right-2 text-slate-400 hover:text-rose-600 text-xs"><i class="fa-solid fa-xmark"></i></button>
      <input value="${escapeAttr(item.name)}" oninput="updateProjectItem(${i},'name',this.value)" placeholder="Project Name" class="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"/>
      <div class="grid grid-cols-2 gap-2">
        <input value="${escapeAttr(item.tech)}" oninput="updateProjectItem(${i},'tech',this.value)" placeholder="Tech Stack" class="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"/>
        <input value="${escapeAttr(item.link)}" oninput="updateProjectItem(${i},'link',this.value)" placeholder="Link" class="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"/>
      </div>
      <textarea rows="2" oninput="updateProjectItem(${i},'bullets',this.value)" placeholder="Bullets" class="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg">${escapeHtml(item.bullets)}</textarea>
    </div>`).join('');

  document.getElementById('education-list').innerHTML = resumeState.education.map((item, i) => `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 relative">
      <button onclick="removeEducationItem(${i})" class="absolute top-2 right-2 text-slate-400 hover:text-rose-600 text-xs"><i class="fa-solid fa-xmark"></i></button>
      <input value="${escapeAttr(item.degree)}" oninput="updateEducationItem(${i},'degree',this.value)" placeholder="Degree" class="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"/>
      <input value="${escapeAttr(item.school)}" oninput="updateEducationItem(${i},'school',this.value)" placeholder="College" class="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"/>
      <div class="grid grid-cols-2 gap-2">
        <input value="${escapeAttr(item.year)}" oninput="updateEducationItem(${i},'year',this.value)" placeholder="Year" class="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"/>
        <input value="${escapeAttr(item.score)}" oninput="updateEducationItem(${i},'score',this.value)" placeholder="CGPA" class="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"/>
      </div>
    </div>`).join('');
}

function renderResumePreview() {
  const r = resumeState;
  const contacts = [r.email, r.phone, r.location, r.linkedin, r.github].filter(Boolean);
  const certs = r.certifications.split('\n').map(c => c.trim()).filter(Boolean);

  const styles = {
    classic: {
      wrapper: 'font-resume text-slate-900 leading-relaxed',
      headerWrap: 'text-center border-b-2 border-slate-900 pb-3 mb-4',
      name: 'text-2xl font-bold uppercase tracking-wide text-slate-900',
      title: 'text-sm font-semibold text-slate-700 mt-0.5',
      contact: 'text-xs text-slate-600 mt-1.5',
      section: 'resume-section mb-4',
      heading: 'text-xs font-bold uppercase tracking-widest border-b border-slate-400 pb-0.5 mb-2 text-slate-900',
      text: 'text-xs text-slate-800',
      meta: 'text-xs text-slate-600'
    },
    modern: {
      wrapper: 'font-sans text-slate-900 leading-relaxed',
      headerWrap: 'text-left border-l-4 border-indigo-600 pl-4 pb-2 mb-5',
      name: 'text-2xl font-extrabold tracking-tight text-slate-900',
      title: 'text-sm font-bold text-indigo-600 mt-0.5',
      contact: 'text-xs text-slate-500 mt-1.5',
      section: 'resume-section mb-4',
      heading: 'text-xs font-extrabold uppercase tracking-wider text-indigo-700 border-b border-indigo-100 pb-1 mb-2',
      text: 'text-xs text-slate-700',
      meta: 'text-xs font-medium text-slate-500'
    },
    compact: {
      wrapper: 'font-sans text-slate-900 leading-snug',
      headerWrap: 'text-left border-b border-slate-800 pb-2 mb-3',
      name: 'text-xl font-bold text-slate-900',
      title: 'text-xs font-semibold text-slate-700',
      contact: 'text-[11px] text-slate-600 mt-1',
      section: 'resume-section mb-2.5',
      heading: 'text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-0.5 mb-1.5',
      text: 'text-[11px] text-slate-800',
      meta: 'text-[11px] text-slate-600'
    }
  };

  const t = styles[currentTemplate] || styles.classic;

  let html = `<div class="${t.wrapper}">
    <div class="${t.headerWrap}">
      <h1 class="${t.name}">${escapeHtml(r.name || 'YOUR NAME')}</h1>
      ${r.title ? `<p class="${t.title}">${escapeHtml(r.title)}</p>` : ''}
      ${contacts.length ? `<p class="${t.contact}">${contacts.map(escapeHtml).join(' &nbsp;|&nbsp; ')}</p>` : ''}
    </div>`;

      


  if (r.summary) {
    html += `<div class="${t.section}">
      <h2 class="${t.heading}">Professional Summary</h2>
      <p class="${t.text}">${escapeHtml(r.summary)}</p>
    </div>`;
  }

  if (r.skills) {
    html += `<div class="${t.section}">
      <h2 class="${t.heading}">Technical Skills</h2>
      <p class="${t.text}">${escapeHtml(r.skills)}</p>
    </div>`;
  }

  if (r.experience.length) {
    html += `<div class="${t.section}"><h2 class="${t.heading}">Experience</h2>`;
    r.experience.forEach(e => {
      const b = e.bullets.split('\n').map(x => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
      html += `<div class="mb-2">
        <div class="flex justify-between items-baseline">
          <span class="${t.text} font-bold">${escapeHtml(e.role || 'Role')}</span>
          <span class="${t.meta}">${escapeHtml(e.duration)}</span>
        </div>
        <div class="${t.text} italic">${escapeHtml(e.company)}</div>
        ${b.length ? `<ul class="list-disc pl-5 mt-0.5 space-y-0.5 ${t.text}">${b.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>` : ''}
      </div>`;
    });
    html += `</div>`;
  }

  if (r.projects.length) {
    html += `<div class="${t.section}"><h2 class="${t.heading}">Projects</h2>`;
    r.projects.forEach(p => {
      const b = p.bullets.split('\n').map(x => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
      html += `<div class="mb-2">
        <div class="flex justify-between items-baseline gap-2">
          <span class="${t.text} font-bold">${escapeHtml(p.name || 'Project')}${p.tech ? ` <span class="font-normal italic ${t.meta}">| ${escapeHtml(p.tech)}</span>` : ''}</span>
          ${p.link ? `<span class="${t.meta}">${escapeHtml(p.link)}</span>` : ''}
        </div>
        ${b.length ? `<ul class="list-disc pl-5 mt-0.5 space-y-0.5 ${t.text}">${b.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>` : ''}
      </div>`;
    });
    html += `</div>`;
  }

  if (r.education.length) {
    html += `<div class="${t.section}"><h2 class="${t.heading}">Education</h2>`;
    r.education.forEach(ed => {
      html += `<div class="flex justify-between items-baseline ${t.text} mb-1">
        <span><strong>${escapeHtml(ed.degree)}</strong> — ${escapeHtml(ed.school)}${ed.score ? ` (${escapeHtml(ed.score)})` : ''}</span>
        <span class="${t.meta}">${escapeHtml(ed.year)}</span>
      </div>`;
    });
    html += `</div>`;
  }

  if (certs.length) {
    html += `<div class="${t.section}">
      <h2 class="${t.heading}">Certifications</h2>
      <ul class="list-disc pl-5 space-y-0.5 ${t.text}">${certs.map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
    </div>`;
  }

  html += `</div>`;
  document.getElementById('resume-preview').innerHTML = html;
}

function getBuiltResumePlainText() {
  const r = resumeState;
  return [
    r.name, r.title, [r.email, r.phone, r.location, r.linkedin, r.github].filter(Boolean).join(' | '),
    r.summary ? `SUMMARY\n${r.summary}` : '',
    r.skills ? `SKILLS\n${r.skills}` : '',
    ...r.experience.map(e => `${e.role} - ${e.company} (${e.duration})\n${e.bullets}`),
    ...r.projects.map(p => `${p.name} | ${p.tech}\n${p.bullets}`),
    ...r.education.map(ed => `${ed.degree} - ${ed.school} (${ed.year}) ${ed.score}`),
    r.certifications ? `CERTIFICATIONS\n${r.certifications}` : ''
  ].filter(Boolean).join('\n\n');
}

function downloadPDF() { setTimeout(() => window.print(), 200); }

async function downloadDOCX() {
  const { Document, Packer, Paragraph, TextRun } = window.docx;
  const lines = getBuiltResumePlainText().split('\n').map(l => new Paragraph({ children: [new TextRun(l)] }));
  const doc = new Document({ sections: [{ children: lines }] });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${(resumeState.name || 'ATS_Resume').replace(/\s+/g, '_')}.docx`;
  a.click(); URL.revokeObjectURL(url);
}

// Auth Guard: Login check + auto-open modal
function requireAuth(actionLabel = "use this feature") {
  if (!window.currentUser) {
    if (typeof showToast === "function") {
      showToast(`Please sign in to ${actionLabel}.`, "info");
    }
    if (typeof window.openAuthModal === "function") {
      window.openAuthModal();
    }
    return false;
  }
  return true;
}

function switchTab(tabName) {
  if ((tabName === 'analyzer' || tabName === 'jobs') && !requireAuth(tabName === 'analyzer' ? 'use ATS Checker' : 'view Job Matches')) {
    return;
  }
  ['builder', 'analyzer', 'jobs'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== tabName);
    const btn = document.getElementById(`tab-btn-${t}`);
    btn.className = t === tabName
      ? 'tab-btn flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all bg-white text-indigo-700 shadow-sm whitespace-nowrap'
      : 'tab-btn flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all text-slate-600 hover:text-slate-900 whitespace-nowrap';
  });
}

function showToast(msg, type = 'info') {
  const colors = { success: 'bg-emerald-600 text-white', error: 'bg-rose-600 text-white', info: 'bg-slate-900 text-white' };
  const el = document.createElement('div');
  el.className = `toast-anim px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg ${colors[type]}`;
  el.textContent = msg;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function escapeHtml(s) { return String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m])); }
function escapeAttr(s) { return escapeHtml(s); }

window.addEventListener('DOMContentLoaded', loadSampleProfile);

// Referral DM Generator
async function draftReferralDM(company, role) {
  const skills = (document.getElementById('f-skills')?.value || '').trim();
  showToast(`Drafting referral DM for ${company}...`, 'info');
  try {
    const res = await fetch(`${API_BASE_URL}/api/generate-referral`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ company, role, skills })
    });
    const data = await res.json();
    const m = data.messages;
    const text = `--- LINKEDIN DM ---\n${m.linkedin_dm}\n\n--- COLD EMAIL ---\nSubject: ${m.cold_email_subject}\n\n${m.cold_email_body}`;
    await navigator.clipboard.writeText(m.linkedin_dm);
    alert(`${text}\n\n(LinkedIn DM automatically copied to clipboard!)`);
  } catch (err) {
    showToast('Could not generate DM. Check backend.', 'error');
  }
}

// Resume-to-Interview Trap Detector
async function runTrapDetector() {
  const btn = document.getElementById('trap-btn');
  const container = document.getElementById('interview-traps-container');
  const resumeText = (document.getElementById('ats-resume-text')?.value || getBuiltResumePlainText()).trim();
  const targetRole = (document.getElementById('ats-verdict-title')?.textContent || 'Software / AI Engineer').trim();

  if (resumeText.length < 30) {
    showToast('Pehle resume upload karein ya Builder mein fill karein!', 'error');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Scanning...';
  container.innerHTML = '<p class="text-xs text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Finding interviewer trap questions from your resume...</p>';

  try {
    const res = await fetch(`${API_BASE_URL}/api/interview-traps`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume_text: resumeText, target_role: targetRole })
    });
    const result = await res.json();
    const traps = result?.data?.traps || [];

    container.innerHTML = traps.map((t, i) => `
      <div class="p-4 rounded-xl bg-rose-50/50 border border-rose-200 space-y-1.5">
        <p class="text-[11px] font-bold uppercase tracking-wider text-rose-700">Trap #${i + 1} • Claim: "${escapeHtml(t.resume_claim)}"</p>
        <p class="text-xs sm:text-sm font-bold text-slate-900">Q: ${escapeHtml(t.trap_question)}</p>
        <p class="text-xs text-slate-600"><strong>Why asked:</strong> ${escapeHtml(t.why_asked)}</p>
        <p class="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 mt-1">
          <strong>How to answer:</strong> ${escapeHtml(t.how_to_answer)}
        </p>
      </div>
    `).join('') || '<p class="text-xs text-slate-400">No traps detected.</p>';
  } catch (err) {
    container.innerHTML = '<p class="text-xs text-rose-600">Error connecting to backend.</p>';
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-shield-halved mr-1"></i> Detect Trap Questions';
  }
}

// GitHub Repo Proof-Check
async function runGitHubProofCheck() {
  const btn = document.getElementById('github-check-btn');
  const container = document.getElementById('github-proof-result');
  let username = document.getElementById('github-username-input').value.trim();

  if (!username) {
    username = (document.getElementById('f-github')?.value || '').trim();
    document.getElementById('github-username-input').value = username;
  }

  if (!username) {
    showToast('Pehle apna GitHub username enter karein!', 'error');
    return;
  }

  const skillBadges = Array.from(document.querySelectorAll('#matched-keywords span'))
    .map(el => el.textContent.trim())
    .filter(s => s && s !== 'None yet' && s !== 'None found');

  const fallbackSkills = (document.getElementById('f-skills')?.value || '')
    .split(',').map(s => s.trim()).filter(Boolean);

  const resumeSkills = skillBadges.length ? skillBadges : fallbackSkills;

  if (!resumeSkills.length) {
    showToast('Pehle resume analyze karein ya Skills field fill karein!', 'error');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Verifying...';
  container.innerHTML = '<p class="text-xs text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Scanning public GitHub repositories...</p>';

  try {
    const res = await fetch(`${API_BASE_URL}/api/github-proof-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ github_username: username, resume_skills: resumeSkills })
    });
    const data = await res.json();

    if (!data.success) {
      container.innerHTML = `<p class="text-xs text-rose-600 font-semibold">${escapeHtml(data.detail || 'Could not verify GitHub.')}</p>`;
      return;
    }

    const scoreColor = data.credibility_score >= 60 ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-amber-700 bg-amber-50 border-amber-200';

    container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border ${scoreColor}">
        <span class="text-xs font-bold">@${escapeHtml(data.username)} • ${data.total_public_repos} Public Repos</span>
        <span class="text-xs font-extrabold">Code Proof Score: ${data.credibility_score}%</span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
          <p class="text-[11px] font-bold text-emerald-700 mb-1.5">✅ Verified on GitHub (${data.verified_skills.length})</p>
          <div class="flex flex-wrap gap-1">
            ${data.verified_skills.length ? data.verified_skills.map(s => `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white text-emerald-700 border border-emerald-200">${escapeHtml(s)}</span>`).join('') : '<span class="text-[11px] text-slate-400">None found</span>'}
          </div>
        </div>
        <div class="p-3 rounded-xl bg-amber-50/60 border border-amber-200">
          <p class="text-[11px] font-bold text-amber-700 mb-1.5">⚠️ No Repo Proof Yet (${data.unverified_skills.length})</p>
          <div class="flex flex-wrap gap-1">
            ${data.unverified_skills.length ? data.unverified_skills.map(s => `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white text-amber-700 border border-amber-200">${escapeHtml(s)}</span>`).join('') : '<span class="text-[11px] text-emerald-600 font-semibold">All skills verified!</span>'}
          </div>
        </div>
      </div>

      ${data.top_repos?.length ? `
        <div class="pt-2">
          <p class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Recent Public Repos</p>
          <div class="flex flex-wrap gap-2">
            ${data.top_repos.map(r => `<a href="${escapeAttr(r.url)}" target="_blank" rel="noopener noreferrer" class="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold transition">${escapeHtml(r.name)} (${escapeHtml(r.language)})</a>`).join('')}
          </div>
        </div>
      ` : ''}
    `;
  } catch (err) {
    container.innerHTML = '<p class="text-xs text-rose-600">Error connecting to backend.</p>';
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-brands fa-github mr-1"></i> Verify Skills';
  }
}

// AI-Slop & Buzzword Detector
async function runAISlopCheck() {
  const btn = document.getElementById('slop-btn');
  const container = document.getElementById('ai-slop-result');
  const resumeText = (document.getElementById('ats-resume-text')?.value || getBuiltResumePlainText()).trim();

  if (resumeText.length < 20) {
    showToast('Pehle resume upload karein ya Builder mein fill karein!', 'error');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Scanning...';
  container.innerHTML = '<p class="text-xs text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Scanning for robotic buzzwords...</p>';

  try {
    const res = await fetch(`${API_BASE_URL}/api/ai-slop-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume_text: resumeText })
    });
    const data = await res.json();

    const badgeColor = data.authenticity_score >= 85
      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
      : data.authenticity_score >= 60
      ? 'bg-amber-50 border-amber-200 text-amber-700'
      : 'bg-rose-50 border-rose-200 text-rose-700';

    container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border ${badgeColor}">
        <span class="text-xs font-bold">${escapeHtml(data.verdict)}</span>
        <span class="text-xs font-extrabold">Human Score: ${data.authenticity_score}%</span>
      </div>
      ${data.detected.length ? `
        <div class="space-y-2 pt-1">
          ${data.detected.map(item => `
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <div>
                <span class="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-xs font-bold">"${escapeHtml(item.phrase)}"</span>
                <span class="text-[11px] text-slate-500 ml-1.5">used ${item.count}x</span>
              </div>
              <span class="text-xs text-emerald-700 font-medium">→ ${escapeHtml(item.suggestion)}</span>
            </div>
          `).join('')}
        </div>
      ` : '<p class="text-xs text-emerald-700 font-semibold">Zero AI-slop buzzwords found! Your resume sounds authentic.</p>'}
    `;
  } catch (err) {
    container.innerHTML = '<p class="text-xs text-rose-600">Error connecting to backend.</p>';
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles mr-1"></i> Check Authenticity';
  }
}

// ATS Parser X-Ray View
function toggleATPXRay() {
  const container = document.getElementById('ats-xray-container');
  const btn = document.getElementById('xray-btn');
  const pre = document.getElementById('ats-xray-text');
  const checks = document.getElementById('ats-xray-checks');
  const wordCountEl = document.getElementById('xray-word-count');

  const rawText = (window.lastParsedResumeText || document.getElementById('ats-resume-text')?.value || getBuiltResumePlainText() || '').trim();

  if (!rawText || rawText.length < 10) {
    showToast('Pehle resume upload karein ya analyze karein!', 'error');
    return;
  }

  const isHidden = container.classList.contains('hidden');
  container.classList.toggle('hidden');

  if (isHidden) {
    pre.textContent = rawText;
    const words = rawText.split(/\s+/).filter(Boolean).length;
    wordCountEl.textContent = `${words} words parsed`;

    const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/.test(rawText);
    const hasPhone = /(\+?\d{1,3}[\s-]?)?\d{10}/.test(rawText);
    const hasWeirdChars = /[■◆●□▪▸►]/.test(rawText);

    const badge = (ok, label) => ok
      ? `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">✅ ${label}</span>`
      : `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">❌ ${label}</span>`;

    checks.innerHTML = [
      badge(hasEmail, 'Email Readable'),
      badge(hasPhone, 'Phone Readable'),
      badge(!hasWeirdChars, hasWeirdChars ? 'Broken Symbols Found' : 'No Broken Icons'),
      badge(words >= 150 && words <= 1000, `Length: ${words} words`)
    ].join('');

    btn.innerHTML = '<i class="fa-solid fa-eye-slash mr-1"></i> Hide Bot X-Ray';
  } else {
    btn.innerHTML = '<i class="fa-solid fa-code mr-1"></i> Show Bot X-Ray';
  }
}

// Save Analyzed / Uploaded Resume Directly to User Profile
async function saveAnalyzedResumeToProfile() {
  if (!requireAuth('save this resume to your profile')) return;

  const btn = document.getElementById('save-analyzed-btn');
  const rawText = (window.lastParsedResumeText || document.getElementById('ats-resume-text')?.value || '').trim();

  if (rawText.length < 30) {
    showToast('First, upload your resume and click Run Analysis!', 'error');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Saving...';

  try {
    const res = await fetch(`${API_BASE_URL}/api/parse-to-builder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume_text: rawText })
    });
    const data = await res.json();

    if (!res.ok || !data.success) {
      throw new Error(data.detail || 'Could not parse resume.');
    }

    const parsed = data.resume_data || {};
    const resumePayload = {
      name: parsed.name || 'Analyzed Resume',
      title: parsed.title || document.getElementById('ats-verdict-title')?.textContent || 'Resume',
      email: parsed.email || '',
      phone: parsed.phone || '',
      location: parsed.location || '',
      linkedin: parsed.linkedin || '',
      github: parsed.github || '',
      summary: parsed.summary || '',
      skills: parsed.skills || '',
      experience: Array.isArray(parsed.experience) ? parsed.experience : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      education: Array.isArray(parsed.education) ? parsed.education : [],
      certifications: parsed.certifications || ''
    };

    const savedId = await window.saveResumeToCloud(resumePayload, null);
    if (savedId) {
      btn.innerHTML = '<i class="fa-solid fa-check mr-1"></i> Saved to Profile';
      setTimeout(() => {
        btn.innerHTML = '<i class="fa-solid fa-bookmark mr-1"></i> Save Resume';
        btn.disabled = false;
      }, 2500);
      return;
    }
  } catch (err) {
    showToast(`Save failed: ${err.message}`, 'error');
  }

  btn.disabled = false;
  btn.innerHTML = '<i class="fa-solid fa-bookmark mr-1"></i> Save Resume';
}


let activeResumeDocId = null;

async function saveCurrentBuilderResume() {
  if (!requireAuth('save your resume')) return;
  const savedId = await window.saveResumeToCloud({ ...resumeState }, activeResumeDocId);
  if (savedId) {
    activeResumeDocId = savedId;
  }
}

// Score History Modal
async function openHistoryModal() {
  if (!requireAuth('view your Score History')) return;
  const modal = document.getElementById("history-modal");
  const container = document.getElementById("history-list-container");
  if (!modal || !container) return;

  modal.classList.remove("hidden");
  container.innerHTML = `<p class="text-xs text-slate-500 text-center py-6"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading your score history...</p>`;

  if (typeof window.loadATSHistory !== "function") {
    container.innerHTML = `<p class="text-xs text-rose-600 text-center py-6">History service not ready. Please refresh.</p>`;
    return;
  }

  const history = await window.loadATSHistory();

  if (!history.length) {
    container.innerHTML = `<p class="text-xs text-slate-500 text-center py-8">No saved scores yet. Run an ATS analysis to track your progress!</p>`;
    return;
  }

  container.innerHTML = history.map(item => {
    const score = Number(item.score || 0);
    const badgeColor = score >= 80
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : score >= 60
      ? "bg-amber-50 text-amber-700 border-amber-200"
      : "bg-rose-50 text-rose-700 border-rose-200";

    const dateStr = item.createdAt?.toDate
      ? item.createdAt.toDate().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
      : "Just now";

    return `
      <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="text-sm font-bold text-slate-900 truncate">${escapeHtml(item.role || "Software Developer")}</p>
          <p class="text-[11px] text-slate-500 mt-0.5">${escapeHtml(dateStr)}</p>
        </div>
        <span class="shrink-0 px-3 py-1 rounded-full text-xs font-extrabold border ${badgeColor}">
          ${score}/100
        </span>
      </div>
    `;
  }).join("");
}

function closeHistoryModal() {
  document.getElementById("history-modal")?.classList.add("hidden");
}


// =====================
// =====================
let cachedProfileResumes = [];
let pendingDeleteDocId = null;
let pendingDeleteType = null; // 'resume' or 'score'

function switchProfileTab(tabName) {
  ['overview', 'scores', 'resumes'].forEach(t => {
    document.getElementById(`ptab-${t}`)?.classList.toggle('hidden', t !== tabName);
    const btn = document.getElementById(`ptab-btn-${t}`);
    if (btn) {
      btn.className = t === tabName
        ? 'px-3.5 py-2 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 transition'
        : 'px-3.5 py-2 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 transition';
    }
  });
}

async function openProfileModal(defaultTab = 'overview') {
  if (!requireAuth('view your profile')) return;

  const modal = document.getElementById("profile-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
  switchProfileTab(defaultTab);

  const u = window.currentUser;
  const displayName = u?.displayName || u?.email?.split("@")[0] || "User";
  document.getElementById("profile-user-name").textContent = displayName;
  document.getElementById("profile-user-email").textContent = u?.email || "";
  document.getElementById("overview-name").textContent = displayName;
  document.getElementById("overview-email").textContent = u?.email || "";

  const resumesBox = document.getElementById("profile-resumes-list");
  const scoresBox = document.getElementById("profile-scores-list");
  resumesBox.innerHTML = `<p class="text-xs text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading resumes...</p>`;
  scoresBox.innerHTML = `<p class="text-xs text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading scores...</p>`;

  const [resumes, scores] = await Promise.all([
    typeof window.loadSavedResumes === "function" ? window.loadSavedResumes() : [],
    typeof window.loadATSHistory === "function" ? window.loadATSHistory() : []
  ]);

  cachedProfileResumes = resumes;
  document.getElementById("profile-stat-resumes").textContent = resumes.length;
  document.getElementById("profile-stat-scores").textContent = scores.length;

  // Render My Resumes
  if (!resumes.length) {
    resumesBox.innerHTML = `<p class="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 text-center">No saved resumes yet. Build or analyze one and click <strong>Save Resume</strong>!</p>`;
  } else {
    resumesBox.innerHTML = resumes.map(r => {
      const updatedStr = r.updatedAt?.toDate
        ? r.updatedAt.toDate().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
        : "Recently";
      return `
        <div class="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-sm font-bold text-slate-900 truncate">${escapeHtml(r.name || "Untitled Resume")}</p>
            <p class="text-[11px] text-slate-500 truncate">${escapeHtml(r.title || "Resume")} • Updated ${escapeHtml(updatedStr)}</p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button onclick="loadResumeFromProfile('${escapeAttr(r.id)}')"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition">
              <i class="fa-solid fa-pen-to-square mr-1"></i>View / Edit
            </button>
            <button onclick="removeResumeFromProfile('${escapeAttr(r.id)}')"
              class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </div>
      `;
    }).join("");
  }

  // Render My ATS Scores (with Resume Name + Delete)
  if (!scores.length) {
    scoresBox.innerHTML = `<p class="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 text-center">No ATS checks yet. Run the ATS Checker to track your progress!</p>`;
  } else {
    scoresBox.innerHTML = scores.map(item => {
      const score = Number(item.score || 0);
      const badgeColor = score >= 80
        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
        : score >= 60
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : "bg-rose-50 text-rose-700 border-rose-200";
      const dateStr = item.createdAt?.toDate
        ? item.createdAt.toDate().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
        : "Just now";
      return `
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-xs sm:text-sm font-bold text-slate-900 truncate">${escapeHtml(item.resumeName || item.role || "Resume")}</p>
            <p class="text-[11px] text-slate-500 truncate">${escapeHtml(item.role || "Software Developer")} • ${escapeHtml(dateStr)}</p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="px-2.5 py-1 rounded-full text-xs font-extrabold border ${badgeColor}">${score}/100</span>
            <button onclick="removeScoreFromProfile('${escapeAttr(item.id)}')"
              class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </div>
      `;
    }).join("");
  }
}

function closeProfileModal() {
  document.getElementById("profile-modal")?.classList.add("hidden");
}

function loadResumeFromProfile(docId) {
  const found = cachedProfileResumes.find(r => r.id === docId);
  if (!found) return;

  activeResumeDocId = docId;
  resumeState = {
    name: found.name || '',
    title: found.title || '',
    email: found.email || '',
    phone: found.phone || '',
    location: found.location || '',
    linkedin: found.linkedin || '',
    github: found.github || '',
    summary: found.summary || '',
    skills: found.skills || '',
    experience: Array.isArray(found.experience) ? found.experience : [],
    projects: Array.isArray(found.projects) ? found.projects : [],
    education: Array.isArray(found.education) ? found.education : [],
    certifications: found.certifications || ''
  };

  populateFormFromState();
  renderDynamicFormLists();
  renderResumePreview();
  closeProfileModal();
  switchTab('builder');
  showToast("Resume loaded! Edit & click Save Resume to update.", "success");
}

function removeResumeFromProfile(docId) {
  pendingDeleteDocId = docId;
  pendingDeleteType = 'resume';
  document.getElementById("delete-confirm-modal")?.classList.remove("hidden");
}

function removeScoreFromProfile(docId) {
  pendingDeleteDocId = docId;
  pendingDeleteType = 'score';
  document.getElementById("delete-confirm-modal")?.classList.remove("hidden");
}

function closeDeleteModal() {
  pendingDeleteDocId = null;
  pendingDeleteType = null;
  document.getElementById("delete-confirm-modal")?.classList.add("hidden");
}

async function confirmDeleteResume() {
  if (!pendingDeleteDocId) return;

  const btn = document.getElementById("confirm-delete-btn");
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Deleting...';
  }

  const docIdToDelete = pendingDeleteDocId;
  const typeToDelete = pendingDeleteType;
  const ok = typeToDelete === 'score'
    ? await window.deleteATSHistory(docIdToDelete)
    : await window.deleteSavedResume(docIdToDelete);

  if (btn) {
    btn.disabled = false;
    btn.textContent = "Yes, Delete";
  }

  closeDeleteModal();

  if (ok) {
    if (typeToDelete === 'resume' && activeResumeDocId === docIdToDelete) {
      activeResumeDocId = null;
    }
    openProfileModal(typeToDelete === 'score' ? 'scores' : 'resumes');
  }
}
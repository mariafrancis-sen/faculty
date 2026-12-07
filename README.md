# Faculty Curriculum Management System

A personal academic resource portal for **Maria Francis**, Assistant Professor, Department of Computer Science and Engineering, **Viswajyothi College of Engineering and Technology (VJCET)**. Students browse learning materials by **Academic Year → Branch → Semester → Subject → Module → Materials**.

> The subjects and materials included are **demonstration content** (codes start with `DEMO-`). Replace them with your real subjects (see sections 10-15).

## 1. Technology stack
HTML5, CSS3, vanilla JavaScript and local JSON files. No frameworks, no build tools, no database, no external services.

## 2. Project structure
```
faculty-curriculum-management/
├── index.html  subjects.html  subject.html  archive.html  profile.html
├── css/style.css
├── js/config.js        <- faculty details (edit this)
├── js/app.js           <- application logic (no need to edit)
├── assets/faculty-photo.jpg   college-logo.png
└── materials/
    ├── academic-index.json    <- list of ALL subjects
    └── 2026-2027/CSE/S5/database-management-systems/
        ├── subject.json       <- subject details and module names
        ├── materials.json     <- list of files shown on the website
        ├── syllabus/  assignments/  lab-materials/  sample-programs/
        ├── modules/module-01/ ... module-05/
        ├── question-papers/internal-examinations/  previous-university-papers/
        └── references/  additional-resources/
```

## 3. Run it locally (important)
The site loads JSON files with `fetch()`, so it **must be served over HTTP**. Double-clicking an HTML file will not work.
- **VS Code:** install *Live Server*, right-click `index.html` → *Open with Live Server*.
- **Python:** open a terminal in the project folder, run `python -m http.server 8000`, then visit `http://localhost:8000`.

It also works on any static host (GitHub Pages, Netlify, college web server). Just upload the folder.

## 4. Customise faculty details
Open `js/config.js` and edit the values. Leave a field as `""` or `[]` to hide it. Biography, expertise, research interests, publications, achievements and profile links are empty now, so those sections are hidden. Set `currentAcademicYear` each year (for example `"2027-2028"`). Years before it appear in the **Academic Archive** automatically.

## 5. Replace the photo and logo
Replace `assets/faculty-photo.jpg` and `assets/college-logo.png` with your files, keeping the same names (or change the paths in `config.js`). The current images are placeholders. Use the official VJCET logo.

## 6. Add a new academic year
1. Create `materials/2027-2028/`.
2. Add branch, semester and subject folders inside it (section 8).
3. Register each subject in `academic-index.json` (section 13).

## 7. Add a new branch or semester
Branches and semesters are just folders plus index entries. Create `materials/2026-2027/ECE/S3/python-programming/` and register the subject with `"branch": "ECE"`, `"semester": "S3"`. The filters update by themselves.

## 8. Add a new subject
1. Create the folder, e.g. `materials/2026-2027/CSE/S5/computer-networks/` (lowercase, hyphens instead of spaces).
2. Copy the folder layout of an existing subject (section 2).
3. Create `subject.json` (section 9) and `materials.json` (section 12).
4. Register it in `academic-index.json`.

## 9. subject.json
```json
{
  "subjectName": "Computer Networks",
  "subjectCode": "CS000",
  "academicYear": "2026-2027",
  "branch": "CSE",
  "semester": "S5",
  "scheme": "Your scheme",
  "description": "Short description.",
  "modules": [
    { "id": "module-01", "name": "Module 1 name" },
    { "id": "module-02", "name": "Module 2 name" }
  ]
}
```
If you do not know module names, use "Module 1", "Module 2". Only enter syllabus content you have the right to share. Remove `"demo": true` for real subjects.

## 10. Add a new module
Create `modules/module-06/`, add `{ "id": "module-06", "name": "..." }` to `subject.json`, and register its files in `materials.json`.

## 11. Add learning materials
1. Copy the file into the right folder, e.g. `modules/module-02/relational-model.pdf`.
2. Add an entry to `materials.json` (next section).
3. Refresh the browser.

Supported formats: PDF, DOC/DOCX, PPT/PPTX, TXT, Markdown, JPG/PNG/WebP, Python/C/C++/Java/JavaScript, SQL, CSV, XLS/XLSX, ZIP. PDFs, images, text, Markdown and code can be previewed; other types are downloaded. Source code is only displayed, never executed.

## 12. materials.json
```json
{
  "materials": [
    { "title": "Module 2 Lecture Notes", "category": "modules", "module": "module-02",
      "type": "Lecture Notes", "file": "modules/module-02/relational-model.pdf",
      "description": "Relational model." },
    { "title": "Assignment 1", "category": "assignments", "type": "Assignment",
      "file": "assignments/assignment-01.pdf", "description": "Practice questions." }
  ]
}
```
- `file` is relative to the subject folder. `..` and full URLs are rejected.
- Entries with a `module` appear under that module. Others appear under their `category`.
- Common categories: `syllabus`, `assignments`, `lab-materials`, `sample-programs`, `question-papers`, `references`, `additional-resources`. Any new category name also works.
- Use `"type": "Internal Examination"` or `"Previous University Paper"` for question papers.
- File names with spaces are fine.

## 13. academic-index.json
```json
{ "subjects": [ {
  "id": "2026-2027-cse-s5-cn", "academicYear": "2026-2027", "branch": "CSE", "semester": "S5",
  "subjectName": "Computer Networks", "subjectCode": "CS000",
  "path": "materials/2026-2027/CSE/S5/computer-networks/" } ] }
```
Every `id` must be unique (letters, numbers, `-`, `_`, `.` only). The `id` is used in the subject page link (`subject.html?id=...`), which students can bookmark or share.

## 14. Remove, rename or replace materials
Delete or replace the file, then remove or update its entry in `materials.json`. If you rename a file, update its `file` value too.

## 15. Privacy
Publish only material you are authorised to share. Do not upload student data, confidential documents, restricted exam papers or answer keys, or passwords.

## 16. Troubleshooting
- **Blank page or "Could not load ..."**: serve the site over HTTP (section 3).
- **Subject missing**: check it is listed in `academic-index.json` and the `path` ends with `/`.
- **Changes not showing**: refresh with Ctrl+F5.
- **JSON errors**: look for missing commas or quotes; paste the file into a JSON validator.
- **Preview says file not found**: the `file` path is wrong or the file was not uploaded. Letter case matters on most servers.
- **Subject shows "Modules: -"**: `subject.json` or `materials.json` is missing or invalid.

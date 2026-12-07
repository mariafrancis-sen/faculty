/* ==========================================================
   js/config.js - ALL faculty-specific information lives here.
   Edit the values below to personalise the website.
   - Leave a field as "" or [] to hide it on the website.
   - Subjects, branches, semesters and materials are NOT set
     here; they come from materials/academic-index.json.
   ========================================================== */
window.FACULTY_CONFIG = {
  // ---- Website ----
  websiteTitle: "Maria Francis | Faculty Resource Portal",
  welcomeMessage: "Welcome to my academic resource portal. Find course materials organised by year, branch, semester and subject.",

  // ---- Institution ----
  college: {
    name: "Viswajyothi College of Engineering and Technology",
    shortName: "VJCET",
    website: "https://vjcet.org/",
    logo: "assets/college-logo.png"          // replace with the official logo
  },

  // ---- Faculty ----
  faculty: {
    name: "Maria Francis",
    designation: "Assistant Professor",
    department: "Computer Science and Engineering",
    qualifications: "MTech",
    experience: "7 years",
    photo: "assets/faculty-photo.jpg",        // replace with your photograph
    biography: "",                            // optional: a few sentences about you
    expertise: [],                            // e.g. ["Databases", "Operating Systems"]
    researchInterests: [],                    // optional
    publications: [],                         // optional: ["Title, Journal, Year"]
    achievements: [],                         // optional
    profileLinks: [],                         // optional: [{ label: "Google Scholar", url: "https://..." }]
    contact: {
      email: "mariafrancis@vjcet.org",
      phone: "9447728157"                     // optional: set to "" to hide
    }
  },

  // ---- Academic ----
  // Years that start before this one are shown in the Academic Archive.
  currentAcademicYear: "2026-2027",

  // ---- Theme ----
  theme: {
    primary: "#0b2545",   // navy
    accent: "#0fa3a3"     // teal
  }
};

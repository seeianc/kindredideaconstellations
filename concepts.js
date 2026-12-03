// concepts.js
// Concepts link different wordings of the same idea, so "Scratch" and "block-based coding"
// both count towards "coding", and "coaching" and "PD" both count towards "professional learning".
// An idea keeps its own words as well, so specific overlaps still score higher.
//
// Tuned for a network of educators and administrators integrating computer science
// and computational thinking into schools. Words nearly everyone uses (computer science,
// students, teachers) are ignored automatically once many ideas are in, so these concepts
// focus on the differences: grade bands, subjects, approaches and roles.
//
// Format: 'concept name': ['word', 'another word', 'two-word phrase', ...]
// Words are matched in any form ("integrate" also matches "integrating" where the endings
// stem alike). Phrases must match word for word. Add or edit concepts as needed.

export const CONCEPTS = {
  // Listed so that "computer science" is read as one term and "science" alone can mean the subject.
  'computer science': ['computer science', 'cs', 'computing', 'cs education', 'cs ed', 'cs for all', 'csforall'],
  'computational thinking': ['computational thinking', 'ct', 'computational', 'abstraction', 'decomposition', 'pattern recognition', 'algorithmic thinking', 'algorithms', 'algorithm', 'logic', 'sequencing', 'loops', 'conditionals', 'debugging', 'problem solving', 'problem-solving'],
  coding: ['coding', 'code', 'programming', 'scratch', 'scratchjr', 'scratch jr', 'block-based', 'blocks', 'python', 'javascript', 'snap', 'code.org', 'app lab', 'game design', 'apps'],
  unplugged: ['unplugged', 'offline', 'screen-free', 'no computers', 'without computers', 'cardboard', 'manipulatives', 'kinesthetic'],
  'robotics & making': ['robotics', 'robot', 'robots', 'microbit', 'microbits', 'sphero', 'lego', 'arduino', 'bee-bot', 'bee-bots', 'beebot', 'drones', 'makerspace', 'maker', 'makers', 'physical computing', 'circuits', 'engineering', 'stem', 'steam'],
  'AI': ['ai', 'artificial intelligence', 'machine learning', 'chatgpt', 'generative', 'genai', 'ai literacy', 'chatbot', 'chatbots', 'large language', 'responsible use', 'acceptable use', 'academic integrity', 'ai ethics', 'ai policy'],
  'data science': ['data', 'data science', 'datasets', 'dataset', 'spreadsheets', 'visualization', 'visualisation', 'graphs', 'statistics'],
  'cyber & digital citizenship': ['cybersecurity', 'cyber', 'digital citizenship', 'online safety', 'privacy', 'internet safety', 'media literacy'],

  // Integration with other subjects
  'math integration': ['bootstrap', 'bootstrap algebra', 'math', 'maths', 'mathematics', 'geometry', 'algebra', 'fractions', 'number sense'],
  'science integration': ['science', 'sciences', 'ngss', 'biology', 'physics', 'chemistry', 'ecosystems', 'simulations', 'simulation'],
  'literacy integration': ['literacy', 'ela', 'reading', 'writing', 'storytelling', 'stories', 'story', 'language arts', 'english language arts', 'narrative'],
  'arts & humanities integration': ['art', 'arts', 'music', 'social studies', 'history', 'humanities', 'animation', 'creative', 'creativity'],
  'cross-curricular integration': ['integration', 'integrate', 'integrating', 'integrated', 'cross-curricular', 'interdisciplinary', 'embed', 'embedding', 'content areas', 'core subjects', 'across subjects'],

  // Grade bands
  'elementary grades': ['elementary', 'primary', 'kindergarten', 'k-2', 'k-5', 'prek', 'pre-k', 'early childhood', 'early grades', 'first grade', 'second grade', 'third grade', 'fourth grade', 'fifth grade', '1st grade', '2nd grade', '3rd grade', '4th grade', '5th grade', 'lower grades', 'upper elementary', 'young learners'],
  'middle school': ['middle school', 'middle', 'ms', 'grades 6-8', '6th grade', '7th grade', '8th grade', '6-8', 'sixth grade', 'seventh grade', 'eighth grade', 'junior high'],
  'high school': ['high school', 'hs', 'secondary', '9th grade', '10th grade', '11th grade', '12th grade', 'ap csp', 'ap csa', 'ap computer science', 'dual enrollment', 'grades 9-12', '9-12'],

  // Workforce: skills gaps and needs, and how they connect to CS in the classroom
  'workforce skills gaps': ['skills gap', 'skills gaps', 'skill gaps', 'skills shortage', 'talent shortage', 'shortage', 'shortages', 'talent pipeline', 'pipeline', 'workforce', 'workforce needs', 'workforce development', 'workforce readiness', 'labor market', 'labour market', 'in-demand', 'high-demand', 'hiring', 'hire', 'unfilled', 'employer needs', 'job readiness', 'career readiness', 'career-ready', 'future of work', 'jobs', 'workplace', 'workplace demands', 'workplace skills'],
  'durable & employability skills': ['soft skills', 'durable skills', 'employability', 'employability skills', 'professional skills', 'essential skills', 'teamwork', 'communication skills', 'communication', 'collaboration skills', 'critical thinking', 'adaptability', 'persistence', 'resilience', 'work ethic', 'time management', 'project management', 'presentation skills', 'agile', 'pair programming'],
  'industry partnerships': ['industry', 'employer', 'employers', 'business', 'businesses', 'company', 'companies', 'industry partners', 'industry partner', 'business partners', 'tech companies', 'advisory board', 'guest speakers', 'guest speaker', 'chamber of commerce', 'workforce board', 'professionals'],
  'work-based learning': ['work-based learning', 'internship', 'internships', 'apprenticeship', 'apprenticeships', 'pre-apprenticeship', 'job shadowing', 'job shadow', 'externship', 'externships', 'capstone', 'capstones', 'client projects', 'real-world', 'real world', 'authentic problems', 'site visits', 'field trips'],
  'credentials & certifications': ['certification', 'certifications', 'certificate', 'certificates', 'credential', 'credentials', 'industry credentials', 'micro-credentials', 'microcredentials', 'badges', 'comptia', 'cisco', 'aws', 'google certificates', 'dual enrollment', 'college credit'],
  'career pathways': ['pathway', 'pathways', 'career', 'careers', 'career exploration', 'career awareness', 'cte', 'career and technical education', 'career technical education', 'college and career', 'post-secondary', 'postsecondary', 'college', 'community college', 'programs of study', 'job', 'occupations'],
  'IT & tech careers': ['information technology', 'it support', 'help desk', 'tech support', 'networking', 'cloud', 'cloud computing', 'software development', 'software engineering', 'web development', 'ux', 'game development', 'tech jobs', 'tech careers', 'cybersecurity careers'],

  // Teaching practice
  'professional learning': ['professional development', 'pd', 'professional learning', 'coaching', 'coach', 'coaches', 'training', 'plc', 'plcs', 'teacher capacity', 'upskilling', 'mentoring', 'mentor', 'co-teaching', 'peer observation', 'lesson study', 'facilitation', 'facilitate', 'facilitating', 'facilitation skills', 'presenter', 'presenting'],
  'curriculum & standards': ['curriculum', 'curricula', 'standards', 'csta', 'scope and sequence', 'units', 'unit', 'cs fundamentals', 'csf', 'csd', 'csp', 'cs discoveries', 'cs principles', 'pacing', 'adopted', 'adoption', 'lessons', 'lesson plans', 'framework', 'frameworks', 'alignment', 'vertical alignment'],
  assessment: ['assessment', 'assessments', 'assess', 'rubric', 'rubrics', 'grading', 'evidence', 'portfolios', 'portfolio', 'formative', 'summative', 'measuring', 'outcomes', 'evaluation'],
  'student engagement': ['engagement', 'engaged', 'motivation', 'project-based', 'pbl', 'inquiry', 'student voice', 'student agency', 'agency', 'design thinking', 'hackathon', 'competitions', 'clubs', 'club', 'student-led', 'authentic', 'esports', 'e-sports'],
  'equity & access': ['equity', 'equitable', 'access', 'inclusion', 'inclusive', 'broadening participation', 'underrepresented', 'girls', 'women', 'multilingual', 'english learners', 'ell', 'ells', 'emergent bilinguals', 'special education', 'sped', 'iep', 'disabilities', 'accessible', 'accessibility', 'students of color', 'culturally responsive', 'culturally relevant', 'belonging', 'all students', 'rural', 'title i'],

  // Systems and leadership
  'leadership & systems': ['administrators', 'administrator', 'admin', 'principal', 'principals', 'leadership', 'district', 'districts', 'superintendent', 'buy-in', 'strategic plan', 'implementation plan', 'school board'],
  'policy & requirements': ['policy', 'policies', 'graduation requirement', 'graduation requirements', 'state standards', 'doe', 'department of education', 'state requirements', 'legislation', 'mandate', 'mandates', 'requirement', 'requirements', 'compliance'],
  'scheduling & time': ['schedule', 'scheduling', 'master schedule', 'instructional time', 'class time', 'bell schedule', 'electives', 'elective', 'rotation', 'specials'],
  'funding & sustainability': ['funding', 'budget', 'budgets', 'grant', 'grants', 'sustainability', 'sustainable', 'sustain', 'scale', 'scaling', 'devices', 'chromebooks', 'ipads', 'infrastructure'],
  'families & community': ['families', 'family', 'parents', 'parent', 'caregivers', 'family night', 'family nights', 'stem night', 'stem nights', 'steam night', 'steam nights', 'coding night', 'community events', 'community event', 'showcase', 'family engagement', 'libraries', 'library', 'after-school', 'afterschool', 'summer camp'],
};

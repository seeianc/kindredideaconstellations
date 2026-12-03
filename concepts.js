// concepts.js
// Concepts link different wordings of the same idea, so "drought" and "extreme heat"
// both count towards "climate", and "teens" and "young people" both count towards "youth".
// An idea keeps its own words as well, so specific overlaps still score higher.
//
// Format: 'concept name': ['word', 'another word', 'two-word phrase', ...]
// Words are matched in any form ("evaluate" also matches "evaluating" and "evaluation"
// where the endings stem alike). Phrases must match word for word.
// Add or edit concepts to suit the vocabulary of your convening.

export const CONCEPTS = {
  youth: ['youth', 'young people', 'young person', 'teen', 'teens', 'teenager', 'teenagers', 'adolescent', 'adolescents', 'adolescence', 'students', 'student', 'kids', 'children', 'child', 'childhood', 'preschool', 'school', 'schools'],
  'mental health': ['mental health', 'wellbeing', 'well-being', 'counselling', 'counseling', 'therapy', 'suicide', 'anxiety', 'depression', 'trauma', 'psychological', 'emotional', 'peer support', 'loneliness'],
  health: ['health', 'healthcare', 'clinic', 'clinics', 'hospital', 'medical', 'disease', 'nutrition', 'public health'],
  climate: ['climate', 'drought', 'flood', 'floods', 'flooding', 'extreme heat', 'heatwave', 'heat', 'wildfire', 'wildfires', 'emissions', 'carbon', 'net zero', 'adaptation', 'resilience', 'water scarcity', 'environment', 'environmental', 'sustainability', 'biodiversity'],
  agriculture: ['farm', 'farms', 'farmer', 'farmers', 'farming', 'agriculture', 'agricultural', 'irrigation', 'crops', 'food security', 'rural'],
  'AI & data': ['ai', 'artificial intelligence', 'machine learning', 'algorithm', 'algorithms', 'algorithmic', 'data', 'privacy', 'technology', 'tech', 'digital', 'automation', 'chatgpt', 'llm'],
  housing: ['housing', 'housed', 'homelessness', 'homeless', 'rent', 'rental', 'renters', 'tenant', 'tenants', 'eviction', 'evictions', 'landlord', 'affordable housing', 'shelter'],
  evaluation: ['evaluation', 'evaluate', 'evaluating', 'measure', 'measuring', 'measurement', 'impact', 'metrics', 'indicators', 'outcomes', 'outcome', 'results', 'evidence', 'learning agenda', 'monitoring', 'dashboards'],
  philanthropy: ['philanthropy', 'philanthropic', 'funder', 'funders', 'funding', 'grant', 'grants', 'grantmaking', 'grant-making', 'pooled fund', 'pooled funds', 'co-investment', 'donor', 'donors', 'foundation', 'foundations', 'investment'],
  equity: ['equity', 'equitable', 'justice', 'inclusion', 'inclusive', 'racial', 'racism', 'marginalised', 'marginalized', 'underserved', 'shifting power', 'power', 'participatory', 'community-led', 'lived experience'],
  education: ['education', 'educational', 'literacy', 'reading', 'teacher', 'teachers', 'curriculum', 'learning outcomes', 'classroom', 'tutoring'],
  economy: ['jobs', 'job', 'employment', 'workforce', 'careers', 'income', 'poverty', 'wages', 'livelihoods', 'economic', 'small business'],
  ethics: ['ethics', 'ethical', 'responsible', 'responsibly', 'consent', 'bias', 'accountability', 'transparency', 'safeguards'],
  policy: ['policy', 'policies', 'advocacy', 'government', 'legislation', 'regulation', 'public sector', 'systems change'],
};

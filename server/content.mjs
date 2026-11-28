import { createHash } from 'node:crypto';

// Original practice prompts. The server, never the wheel animation, selects a prompt.
const spinPrompts = [
  ["tech-attention", "Technology", "What's your take on having phone-free time every day?", "Say whether you would try it, and give one everyday example."],
  ["tech-ai-learning", "Technology", "What's your take on using AI for homework?", "Share your view, one reason, and when it might help or get in the way."],
  ["tech-design", "Technology", "What makes an app worth keeping on your phone?", "Pick an app you know and explain what makes it useful."],
  ["science-uncertainty", "Science", "Is it okay to change your mind when you learn something new?", "Give a reason and a simple example."],
  ["science-experiment", "Science", "Would you try a study trick you saw online?", "Explain how you would decide whether it works for you."],
  ["science-news", "Science", "Would you share a surprising science fact before checking it?", "Say what you would do and why."],
  ["society-library", "Society", "What's your take on libraries having games and hangout spaces?", "Share a reason and consider someone who wants a quiet place."],
  ["society-listening", "Society", "Can you stay friends with someone you disagree with?", "Use a familiar example to explain your view."],
  ["society-shared-space", "Society", "What would you add to your neighbourhood to make it more fun?", "Pick one idea and explain who would enjoy it."],
  ["culture-traditions", "Culture", "What's your take on giving old traditions a modern twist?", "Give an example and consider why someone might prefer the original."],
  ["culture-stories", "Culture", "Can a movie change how you see someone else’s life?", "Share an example and explain what a single movie might leave out."],
  ["culture-museums", "Culture", "Would you rather visit a museum or watch a video about it?", "Choose one and give an example of what makes it interesting."],
  ["environment-waste", "Environment", "What's your take on saving leftovers instead of throwing them away?", "Give a practical example and one challenge."],
  ["environment-parks", "Environment", "Would you rather have more parks or more shops near home?", "Pick a side, give a reason, and consider the other choice."],
  ["environment-repair", "Environment", "Would you fix a broken phone or buy a new one?", "Explain what would affect your choice."],
  ["business-feedback", "Business", "Do you prefer honest feedback or lots of encouragement?", "Give an example of feedback that would help you."],
  ["business-flexibility", "Business", "What's your take on a four-day working week?", "Give a reason and consider a job where it could be tricky."],
  ["business-success", "Business", "What makes you go back to the same shop or café?", "Choose one thing besides price and explain why it matters."],
];

const debatePrompts = [
  ['debate-ai', 'Technology', 'Schools should allow AI assistants for homework when students explain how they used them.', 'Consider learning, access, privacy, and how teachers could assess independent understanding. No particular stance is expected.'],
  ['debate-research', 'Science', 'Publicly funded research papers should be freely available to everyone.', 'Consider public access, research costs, publishing work, and practical ways to fund quality review.'],
  ['debate-libraries', 'Society', 'Public libraries should prioritise shared learning spaces over expanding book collections.', 'Consider different community needs and the trade-offs involved in a limited budget.'],
  ['debate-museums', 'Culture', 'Public museums should make their permanent collections free to visit.', 'Consider access, funding, conservation, and alternative ways to support museums.'],
  ['debate-repair', 'Environment', 'Manufacturers should make everyday electronics easier for customers to repair.', 'Consider waste, cost, safety, product design, and the needs of smaller manufacturers.'],
  ['debate-workweek', 'Business', 'More organisations should trial a shorter working week without reducing pay.', 'Consider service coverage, workload, productivity, and whether the same arrangement suits every role.'],
];

const perspectivePrompts = new Set(['tech-attention', 'tech-ai-learning', 'society-library', 'culture-traditions', 'culture-stories', 'environment-waste', 'environment-parks', 'business-flexibility', 'business-success']);
export const prompts = [
  ...spinPrompts.map(([id, category, question, context]) => ({ id, mode: 'spin_speak', question, category, context, difficulty: 'beginner', bridgeDimensions: perspectivePrompts.has(id) ? ['B','R','I','D','G','E'] : ['B','R','I','G','E'] })),
  ...debatePrompts.map(([id, category, question, context]) => ({ id, mode: 'debate', question, category, context, difficulty: 'beginner' })),
];

// Curated reading, not a live news feed. Dates are the original publication dates;
// no publication time is invented when the publisher supplies only a date.
// Summaries/questions are original editorial writing; source articles are linked,
// not republished. No source images or full article text are bundled.
const readingCatalogue = [
  {
    id: 'webb-atmosphere',
    title: 'What can a distant planet teach us about evidence?',
    source: 'NASA',
    sourceUrl: 'https://science.nasa.gov/missions/webb/nasas-webb-hints-at-possible-atmosphere-surrounding-rocky-exoplanet/',
    publishedAt: '2024-05-08',
    category: 'Science',
    summary: 'NASA reported that observations from the James Webb Space Telescope suggest gases may surround the hot rocky planet 55 Cancri e. The measurements are consistent with an atmosphere containing carbon monoxide or carbon dioxide. This is evidence to investigate, rather than proof that the planet is habitable.',
    questions: [
      'Understand: What did the observations suggest, and what did they not establish?',
      'Examine: Why is the word “may” useful when communicating this finding?',
      'Consider another view: What additional observation could strengthen or challenge the explanation?',
    ],
    readMinutes: 3,
  },
  {
    id: 'ai-in-learning',
    title: 'Keeping people at the centre of AI in education',
    source: 'UNESCO',
    sourceUrl: 'https://www.unesco.org/en/articles/guidance-generative-ai-education-and-research',
    publishedAt: '2023-09-07',
    category: 'Technology',
    summary: 'UNESCO published guidance on using generative AI in education and research. It calls for a human-centred approach, with policy planning and the development of people’s capabilities alongside the technology. The central learning question is how a tool can support a person’s understanding and agency.',
    questions: [
      'Understand: What does a human-centred approach to educational AI mean to you?',
      'Examine: What evidence would show that a tool improves understanding rather than only task completion?',
      'Consider another view: How might a student’s needs differ from a teacher’s or a parent’s?',
    ],
    readMinutes: 3,
  },
  {
    id: 'social-connection',
    title: 'Connection is about more than the number of people we know',
    source: 'World Health Organization',
    sourceUrl: 'https://www.who.int/news-room/questions-and-answers/item/social-connection',
    publishedAt: '2025-06-30',
    category: 'Society',
    summary: 'WHO describes social connection through three aspects: the structure of relationships, the support people exchange, and the quality of their interactions. These distinctions show why a count of contacts alone cannot describe a person’s social experience. The source also distinguishes social isolation from loneliness.',
    questions: [
      'Understand: How do relationship structure, support, and quality differ?',
      'Examine: Why might counting social contacts leave out important information?',
      'Consider another view: How could a community initiative support different preferences for connection?',
    ],
    readMinutes: 3,
  },
  {
    id: 'living-heritage',
    title: 'Keeping traditions alive through change and exchange',
    source: 'UNESCO',
    sourceUrl: 'https://www.unesco.org/en/articles/unesco-celebrates-20-years-living-heritage-adding-55-new-inscriptions-its-list',
    publishedAt: '2023-12-08',
    category: 'Culture',
    summary: 'At its December 2023 committee meeting, UNESCO added 55 cultural practices across its living-heritage lists and register. The announcement emphasised how knowledge and practices pass between people and generations. It also highlighted shared nominations across countries and the role of communities in safeguarding their heritage.',
    questions: [
      'Understand: How does living heritage differ from a historic building or object?',
      'Examine: What might be lost if preservation focused only on recording a tradition?',
      'Consider another view: How could a tradition adapt while remaining meaningful to its community?',
    ],
    readMinutes: 3,
  },
  {
    id: 'food-waste',
    title: 'Small habits, a much bigger food-waste question',
    source: 'UN Environment Programme',
    sourceUrl: 'https://www.unep.org/news-and-stories/press-release/world-squanders-over-1-billion-meals-day-un-report',
    publishedAt: '2024-03-27',
    category: 'Environment',
    summary: 'UNEP’s 2024 Food Waste Index report estimated that households wasted more than one billion meals a day in 2022. The report considers waste at household, food-service, and retail levels. Its findings invite questions about both individual habits and the wider systems that shape how food is bought, used, and discarded.',
    questions: [
      'Understand: Which year do the reported household estimates describe?',
      'Examine: What would you need to measure to know whether a food-waste initiative works?',
      'Consider another view: How could retailers and households share responsibility without assuming equal control?',
    ],
    readMinutes: 3,
  },
  {
    id: 'working-time',
    title: 'Rethinking the shape of a working week',
    source: 'International Labour Organization',
    sourceUrl: 'https://www.ilo.org/publications/working-time-and-work-life-balance-around-world',
    publishedAt: '2023-01-06',
    category: 'Business',
    summary: 'An ILO report examines both the length of working hours and how work schedules are arranged. It finds that working longer than people would prefer is associated with poorer reported work-life balance. The report discusses reduced hours and flexible arrangements while drawing attention to differences in workers’ circumstances.',
    questions: [
      'Understand: How is the number of working hours different from the arrangement of those hours?',
      'Examine: Why does an association alone not show that one change will help every worker?',
      'Consider another view: What would a fair trial need to consider for roles with fixed service hours?',
    ],
    readMinutes: 3,
  },
];

export const articles = readingCatalogue.map(article => ({
  ...article,
  license: 'Original editorial summary and questions; source article linked only. Publisher retains rights to its content.',
  summaryType: 'Original editorial summary',
  questionsType: 'App-authored reflection questions',
  ingestedAt: '2026-10-13T12:33:25.000Z',
  contentHash: createHash('sha256').update(JSON.stringify({ sourceUrl: article.sourceUrl, publishedAt: article.publishedAt, summary: article.summary, questions: article.questions })).digest('hex'),
}));

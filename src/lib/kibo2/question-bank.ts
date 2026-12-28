/**
 * Curated question bank for KIBO 2.0 boss battles.
 * Pure data + lookups (no database or browser APIs) so it can be unit tested.
 * Answers are only ever sent to the server-side battle engine; clients never
 * receive `answerIndex`.
 */

export interface BankQuestion {
  id: string;
  subject: string;
  topic: string;
  difficulty: 1 | 2 | 3;
  prompt: string;
  options: string[];
  answerIndex: number;
  hint: string;
  explanation: string;
  /** A plainer re-explanation shown when a student asks for it or struggles. */
  simpler: string;
}

export const BOSS_NAMES: Record<string, string> = {
  mathematics: "The Infinite Equation",
  "computer science": "The Null Pointer Wyrm",
  literature: "The Unreliable Narrator",
  biology: "The Mitochondrial Hydra",
};

export const QUESTION_BANK: BankQuestion[] = [
  // ---------- Mathematics ----------
  {
    id: "math-1", subject: "Mathematics", topic: "Algebra", difficulty: 1,
    prompt: "What is the value of x in 2x + 6 = 14?",
    options: ["3", "4", "5", "8"], answerIndex: 1,
    hint: "Subtract 6 from both sides first.",
    explanation: "2x = 8, so x = 4.",
    simpler: "Take 6 away from 14 to get 8. Split 8 into two equal parts: each part is 4.",
  },
  {
    id: "math-2", subject: "Mathematics", topic: "Derivatives", difficulty: 1,
    prompt: "What is the derivative of x²?",
    options: ["x", "2x", "2", "x³/3"], answerIndex: 1,
    hint: "Bring the power down in front, then reduce the power by one.",
    explanation: "d/dx x² = 2x.",
    simpler: "The small 2 moves to the front and the power drops to 1, giving 2x.",
  },
  {
    id: "math-3", subject: "Mathematics", topic: "Probability", difficulty: 1,
    prompt: "A fair coin is flipped once. What is P(heads)?",
    options: ["0", "1/4", "1/2", "1"], answerIndex: 2,
    hint: "A fair coin has two equally likely outcomes.",
    explanation: "One favourable outcome out of two equally likely outcomes is 1/2.",
    simpler: "There are two sides and one of them is heads. So it's one out of two.",
  },
  {
    id: "math-4", subject: "Mathematics", topic: "Geometry", difficulty: 1,
    prompt: "What is the sum of the interior angles of a triangle?",
    options: ["90°", "180°", "270°", "360°"], answerIndex: 1,
    hint: "Think of a triangle as two halves of a rectangle cut diagonally.",
    explanation: "The interior angles of any triangle always add up to 180°.",
    simpler: "Any triangle, however pointy, has its three inside corners adding to a half-turn: 180°.",
  },
  {
    id: "math-5", subject: "Mathematics", topic: "Algebra", difficulty: 2,
    prompt: "Which expression is equal to 3(x + 2)?",
    options: ["3x + 2", "3x + 6", "x + 6", "3x + 5"], answerIndex: 1,
    hint: "Multiply 3 by every term inside the bracket.",
    explanation: "3 · x + 3 · 2 = 3x + 6.",
    simpler: "Give the 3 to both x and 2. x becomes 3x and 2 becomes 6.",
  },
  {
    id: "math-6", subject: "Mathematics", topic: "Derivatives", difficulty: 2,
    prompt: "What is d/dx of 3x³ − 5x?",
    options: ["9x² − 5", "3x² − 5", "9x³ − 5", "9x² − 5x"], answerIndex: 0,
    hint: "Differentiate each term separately.",
    explanation: "3x³ becomes 9x², and 5x becomes 5, giving 9x² − 5.",
    simpler: "Handle each piece on its own: 3x³ → multiply by 3 and drop the power → 9x². 5x → 5.",
  },
  {
    id: "math-7", subject: "Mathematics", topic: "Probability", difficulty: 2,
    prompt: "Two fair dice are rolled. What is P(sum = 7)?",
    options: ["1/6", "1/12", "5/36", "7/36"], answerIndex: 0,
    hint: "List the pairs that add to 7, such as (1,6) and (2,5).",
    explanation: "There are 6 favourable pairs out of 36 equally likely outcomes: 6/36 = 1/6.",
    simpler: "Count the pairs that make 7: there are six. There are 36 pairs in total, so it's 6 out of 36.",
  },
  {
    id: "math-8", subject: "Mathematics", topic: "Geometry", difficulty: 2,
    prompt: "A circle has radius 3. What is its area? (Leave the answer in terms of π.)",
    options: ["6π", "9π", "3π", "18π"], answerIndex: 1,
    hint: "Area = π r².",
    explanation: "π × 3² = 9π.",
    simpler: "Square the radius first: 3 × 3 = 9. Then attach π: 9π.",
  },
  {
    id: "math-9", subject: "Mathematics", topic: "Algebra", difficulty: 3,
    prompt: "For f(x) = x² − 4, which positive x gives f(x) = 0?",
    options: ["4", "2", "−2", "0"], answerIndex: 1,
    hint: "Factor x² − 4 as a difference of squares.",
    explanation: "x² − 4 = (x − 2)(x + 2), so the positive root is x = 2.",
    simpler: "Which positive number, multiplied by itself, equals 4? That's 2.",
  },

  // ---------- Computer Science ----------
  {
    id: "cs-1", subject: "Computer Science", topic: "Variables & Loops", difficulty: 1,
    prompt: "How many times does `for i in range(3):` run?",
    options: ["2", "3", "4", "Forever"], answerIndex: 1,
    hint: "range(3) counts 0, 1, 2.",
    explanation: "range(3) produces 0, 1 and 2, so the loop body runs three times.",
    simpler: "Python starts counting at 0 and stops before 3. That's three numbers.",
  },
  {
    id: "cs-2", subject: "Computer Science", topic: "Variables & Loops", difficulty: 1,
    prompt: "Which operator assigns a value to a variable in Python?",
    options: ["==", "=", "===", "=>"], answerIndex: 1,
    hint: "Assignment is a single equals sign.",
    explanation: "= stores a value in a variable. == compares two values.",
    simpler: "One equals sign means 'put this value in the box'. Two equals signs mean 'are these the same?'",
  },
  {
    id: "cs-3", subject: "Computer Science", topic: "Data Structures", difficulty: 1,
    prompt: "Which structure follows Last-In-First-Out (LIFO) order?",
    options: ["Queue", "Stack", "Tree", "Graph"], answerIndex: 1,
    hint: "Think of a pile of plates.",
    explanation: "A stack removes the most recently added item first.",
    simpler: "Like a pile of plates: you add to the top and take from the top.",
  },
  {
    id: "cs-4", subject: "Computer Science", topic: "Databases", difficulty: 1,
    prompt: "What does the SQL SELECT statement do?",
    options: ["Deletes rows", "Retrieves rows", "Creates tables", "Renames columns"], answerIndex: 1,
    hint: "It reads data without changing it.",
    explanation: "SELECT retrieves rows from one or more tables.",
    simpler: "SELECT is like asking the database a question and reading the answer.",
  },
  {
    id: "cs-5", subject: "Computer Science", topic: "Algorithms", difficulty: 2,
    prompt: "What is the average time complexity of binary search on a sorted array?",
    options: ["O(n)", "O(log n)", "O(n log n)", "O(1)"], answerIndex: 1,
    hint: "Each step halves the remaining search space.",
    explanation: "Halving the search space each step needs about log₂ n comparisons.",
    simpler: "Each guess throws away half the list, so you only need a few guesses even for huge lists.",
  },
  {
    id: "cs-6", subject: "Computer Science", topic: "Data Structures", difficulty: 2,
    prompt: "Which lookup is typically O(1) on average?",
    options: ["Linked list access by index", "Hash table lookup by key", "Unsorted list search", "Bubble search"], answerIndex: 1,
    hint: "A hash function jumps straight to the right bucket.",
    explanation: "Hash tables compute where a key should live, so lookups are constant time on average.",
    simpler: "A hash table is like a labelled locker room: you go straight to the locker instead of checking every one.",
  },
  {
    id: "cs-7", subject: "Computer Science", topic: "Databases", difficulty: 2,
    prompt: "Which constraint guarantees each row can be uniquely identified?",
    options: ["FOREIGN KEY", "PRIMARY KEY", "CHECK", "DEFAULT"], answerIndex: 1,
    hint: "Its name suggests it is the main identifier of a row.",
    explanation: "A PRIMARY KEY is unique and not null for each row.",
    simpler: "The primary key is each row's name tag. No two rows can share one.",
  },
  {
    id: "cs-8", subject: "Computer Science", topic: "Algorithms", difficulty: 2,
    prompt: "Which sorting algorithm repeatedly swaps adjacent out-of-order items?",
    options: ["Merge sort", "Quick sort", "Bubble sort", "Heap sort"], answerIndex: 2,
    hint: "The bigger values 'bubble' to the end.",
    explanation: "Bubble sort compares neighbours and swaps them when out of order.",
    simpler: "Walk down the list swapping neighbours that are in the wrong order, and repeat until nothing needs swapping.",
  },
  {
    id: "cs-9", subject: "Computer Science", topic: "Algorithms", difficulty: 3,
    prompt: "A recursive function has no base case. What is the most likely result?",
    options: ["Faster execution", "Stack overflow", "Automatic memoization", "A guaranteed compile error"], answerIndex: 1,
    hint: "Every call waits for another call that never stops.",
    explanation: "Calls keep stacking until the call stack runs out of memory: a stack overflow.",
    simpler: "The function keeps calling itself and never says 'stop', so the computer runs out of room to remember the calls.",
  },

  // ---------- Literature ----------
  {
    id: "lit-1", subject: "Literature", topic: "Poetry", difficulty: 1,
    prompt: "A traditional sonnet is made of how many lines?",
    options: ["12", "14", "16", "10"], answerIndex: 1,
    hint: "Count the lines of Shakespeare's sonnets.",
    explanation: "A traditional sonnet has 14 lines.",
    simpler: "A sonnet is a short poem of fourteen lines.",
  },
  {
    id: "lit-2", subject: "Literature", topic: "Narrative Techniques", difficulty: 1,
    prompt: "In first-person narration, who tells the story?",
    options: ["An unseen narrator only", "A character using 'I'", "The author directly", "The reader"], answerIndex: 1,
    hint: "Look for the pronoun 'I'.",
    explanation: "First person means a character inside the story narrates using 'I'.",
    simpler: "When the story says 'I walked to the shop', one of the characters is telling it.",
  },
  {
    id: "lit-3", subject: "Literature", topic: "Literary Movements", difficulty: 1,
    prompt: "Romanticism strongly emphasised which quality?",
    options: ["Strict logic", "Emotion and nature", "Industrial efficiency", "Scientific detachment"], answerIndex: 1,
    hint: "Think of poets wandering through mountains and feeling deeply.",
    explanation: "Romantic writers valued feeling, imagination and the natural world.",
    simpler: "Romantic writers loved big feelings and wild nature more than rules.",
  },
  {
    id: "lit-4", subject: "Literature", topic: "Poetry", difficulty: 2,
    prompt: "What is a metaphor?",
    options: ["A comparison using like or as", "A direct identification of one thing with another", "Deliberate exaggeration", "Repeated sounds at line starts"], answerIndex: 1,
    hint: "A simile says 'like' or 'as'; a metaphor just says it is.",
    explanation: "A metaphor describes one thing as if it were another, without like or as.",
    simpler: "'Her smile was sunshine' is a metaphor: it says the smile IS sunshine, without using 'like'.",
  },
  {
    id: "lit-5", subject: "Literature", topic: "Narrative Techniques", difficulty: 2,
    prompt: "What is foreshadowing?",
    options: ["Hints about future events", "Repeated sounds", "A flashback", "A summary of the plot"], answerIndex: 0,
    hint: "It plants clues before something happens.",
    explanation: "Foreshadowing hints at events that will happen later in the story.",
    simpler: "It's a clue the author drops early, like a storm cloud before the storm.",
  },
  {
    id: "lit-6", subject: "Literature", topic: "Literary Movements", difficulty: 2,
    prompt: "Modernist writers often use which technique?",
    options: ["Stream of consciousness", "Strict rhyme only", "Epic invocation", "Fairy-tale openings"], answerIndex: 0,
    hint: "The writing follows a character's thoughts as they flow.",
    explanation: "Stream of consciousness mirrors the continuous flow of a mind's thoughts.",
    simpler: "The writing follows thoughts as they wander, without neat sentences or tidy order.",
  },
  {
    id: "lit-7", subject: "Literature", topic: "Narrative Techniques", difficulty: 3,
    prompt: "An unreliable narrator is best described as one whose...",
    options: ["Always tells the truth", "Credibility the reader should question", "Speaks only in verse", "Is always the author"], answerIndex: 1,
    hint: "Ask: can I trust what this narrator says?",
    explanation: "An unreliable narrator's account is distorted, biased or mistaken, so readers must judge it critically.",
    simpler: "It's a narrator you shouldn't fully believe, because they lie, forget, or see things wrongly.",
  },
  {
    id: "lit-8", subject: "Literature", topic: "Poetry", difficulty: 3,
    prompt: "What does enjambment do in a poem?",
    options: ["Ends a line with a full stop", "Continues a sentence across line breaks", "Repeats the first line", "Adds a rhyme scheme"], answerIndex: 1,
    hint: "The sentence 'jumps' over the end of the line.",
    explanation: "Enjambment carries a sentence beyond the end of a line, creating momentum or tension.",
    simpler: "The sentence doesn't stop at the end of the line; it spills into the next one.",
  },
  {
    id: "lit-9", subject: "Literature", topic: "Literary Movements", difficulty: 3,
    prompt: "Which movement is most associated with the phrase 'art for art's sake'?",
    options: ["Aestheticism", "Naturalism", "Realism", "Dadaism"], answerIndex: 0,
    hint: "It values beauty above moral or social purpose.",
    explanation: "Aestheticism held that art's value lies in beauty alone.",
    simpler: "Aestheticists thought art should just be beautiful, not preachy or useful.",
  },

  // ---------- Biology ----------
  {
    id: "bio-1", subject: "Biology", topic: "Cells", difficulty: 1,
    prompt: "Which organelle is known as the powerhouse of the cell?",
    options: ["Nucleus", "Mitochondrion", "Ribosome", "Golgi body"], answerIndex: 1,
    hint: "It produces ATP through respiration.",
    explanation: "Mitochondria release most of the energy cells use via cellular respiration.",
    simpler: "Mitochondria turn food into energy the cell can use.",
  },
  {
    id: "bio-2", subject: "Biology", topic: "Photosynthesis", difficulty: 1,
    prompt: "Which gas do plants absorb for photosynthesis?",
    options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Helium"], answerIndex: 2,
    hint: "Animals breathe it out.",
    explanation: "Plants take in carbon dioxide and release oxygen during photosynthesis.",
    simpler: "Plants breathe in the gas we breathe out, and use it to make sugar.",
  },
  {
    id: "bio-3", subject: "Biology", topic: "Ecology", difficulty: 1,
    prompt: "A group of organisms of the same species living in one area is called a...",
    options: ["Community", "Population", "Ecosystem", "Biome"], answerIndex: 1,
    hint: "It's a count of one species in one place.",
    explanation: "A population is all individuals of one species living in the same area.",
    simpler: "One kind of animal or plant living in one place is a population.",
  },
  {
    id: "bio-4", subject: "Biology", topic: "Genetics", difficulty: 2,
    prompt: "In a cross Aa × Aa, what fraction of offspring are aa?",
    options: ["1/4", "1/2", "3/4", "0"], answerIndex: 0,
    hint: "Draw a Punnett square with 4 boxes.",
    explanation: "Of the four equally likely combinations, one is aa: 1/4.",
    simpler: "Make a 2×2 grid of the parents' letters. Only one box has two small 'a's.",
  },
  {
    id: "bio-5", subject: "Biology", topic: "Photosynthesis", difficulty: 2,
    prompt: "Where do the light-dependent reactions of photosynthesis take place?",
    options: ["Stroma", "Thylakoid membrane", "Cytoplasm", "Nucleolus"], answerIndex: 1,
    hint: "Chlorophyll sits in stacked membrane discs.",
    explanation: "Light reactions occur on the thylakoid membranes inside chloroplasts.",
    simpler: "The light part happens on the stacked green membranes inside the chloroplast.",
  },
  {
    id: "bio-6", subject: "Biology", topic: "Cells", difficulty: 2,
    prompt: "Which structure controls what enters and leaves a cell?",
    options: ["Cell wall", "Cell membrane", "Vacuole", "Lysosome"], answerIndex: 1,
    hint: "It surrounds the entire cell and is selectively permeable.",
    explanation: "The cell membrane is selectively permeable and regulates transport.",
    simpler: "It's the cell's gatekeeper: a thin skin that lets some things in and keeps others out.",
  },
  {
    id: "bio-7", subject: "Biology", topic: "Genetics", difficulty: 3,
    prompt: "Which best describes a codon?",
    options: ["Three consecutive bases that code for one amino acid", "A type of enzyme", "A protein folding site", "A whole chromosome"], answerIndex: 0,
    hint: "Count the bases in one 'word' of the genetic code.",
    explanation: "A codon is a triplet of nucleotides specifying a particular amino acid.",
    simpler: "DNA is read in three-letter words. Each word tells the cell which amino acid to add.",
  },
  {
    id: "bio-8", subject: "Biology", topic: "Ecology", difficulty: 3,
    prompt: "What trophic level do primary producers occupy?",
    options: ["Consumers", "Decomposers", "The first trophic level", "The apex predator level"], answerIndex: 2,
    hint: "Producers make their own food, so they come first.",
    explanation: "Producers, such as plants, form the base of food chains: the first trophic level.",
    simpler: "Plants make their own food, so they sit at the bottom of the food chain.",
  },
  {
    id: "bio-9", subject: "Biology", topic: "Cells", difficulty: 3,
    prompt: "In osmosis, water moves from which region to which?",
    options: ["High solute to low solute", "Low solute to high solute", "No movement occurs", "Only by active transport"], answerIndex: 1,
    hint: "Water moves toward the saltier side.",
    explanation: "Water diffuses from a region of low solute concentration (high water potential) to high solute concentration.",
    simpler: "Water heads toward the saltier, sugary side to even things out.",
  },
];

/** Lowercased subject -> questions, case-insensitive lookup. */
export function bankForSubject(subjectName: string): BankQuestion[] {
  const key = subjectName.trim().toLowerCase();
  return QUESTION_BANK.filter((q) => q.subject.toLowerCase() === key);
}

export function bossNameFor(subjectName: string): string {
  return BOSS_NAMES[subjectName.trim().toLowerCase()] ?? `The Guardian of ${subjectName}`;
}

/** Returns a simpler explanation for a topic if the bank has one. */
export function simplerExplanationFor(subjectName: string, topicName: string): string | null {
  const topicKey = topicName.trim().toLowerCase();
  const match = bankForSubject(subjectName).find(
    (q) => q.topic.toLowerCase() === topicKey
  );
  return match ? match.simpler : null;
}

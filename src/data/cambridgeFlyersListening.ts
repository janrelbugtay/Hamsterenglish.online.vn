import { MagicBallCard } from '../utils/magicBallTypes';

export type FlyersBookId = 'all' | 'Flyers 1' | 'Flyers 2' | 'Flyers 3' | 'Flyers 4';
export type FlyersPartId = 'all' | 'Part 1' | 'Part 2' | 'Part 3' | 'Part 4' | 'Part 5';

export interface CambridgeFlyersItem {
  id: string;
  book: 'Flyers 1' | 'Flyers 2' | 'Flyers 3' | 'Flyers 4';
  part: 'Part 1' | 'Part 2' | 'Part 3' | 'Part 4' | 'Part 5';
  topic: string;
  transcript: string;
  durationSec: number; // Strictly 3.5s - 5.0s max when spoken at 1x speed
}

/**
 * 80 Cambridge A2 Flyers Listening-style short dictation sentences (3.5-5.0s max each)
 * organized across Flyers Books 1, 2, 3, and 4 and covering all 5 official Flyers Listening parts:
 * Part 1 (People & Actions), Part 2 (Forms, Dates & Spelling), Part 3 (Matching Objects & Places),
 * Part 4 (Everyday Short Dialogues), and Part 5 (Colour, Prepositions & Writing Labels).
 */
export const CAMBRIDGE_FLYERS_LISTENING_ITEMS: CambridgeFlyersItem[] = [
  // =========================================================================
  // CAMBRIDGE A2 FLYERS 1 (20 clips)
  // =========================================================================
  // Part 1: People & Actions
  { id: 'flyers_b1_01', book: 'Flyers 1', part: 'Part 1', topic: 'Park Scene', transcript: 'William is wearing a striped jumper near the swings.', durationSec: 4.2 },
  { id: 'flyers_b1_02', book: 'Flyers 1', part: 'Part 1', topic: 'Park Scene', transcript: 'Emma is sitting on the grass with a spotted umbrella.', durationSec: 4.4 },
  { id: 'flyers_b1_03', book: 'Flyers 1', part: 'Part 1', topic: 'Museum Visit', transcript: 'Harry is taking a photo of the giant dinosaur.', durationSec: 4.2 },
  { id: 'flyers_b1_04', book: 'Flyers 1', part: 'Part 1', topic: 'School Yard', transcript: 'Sophia is carrying a heavy rucksack across the playground.', durationSec: 4.3 },
  // Part 2: Listen & Write (Forms, Clubs, Spelling)
  { id: 'flyers_b1_05', book: 'Flyers 1', part: 'Part 2', topic: 'Art Club', transcript: 'Our Saturday art club begins at quarter past ten.', durationSec: 4.2 },
  { id: 'flyers_b1_06', book: 'Flyers 1', part: 'Part 2', topic: 'School Trip', transcript: 'Please bring a warm jacket and a packed lunch.', durationSec: 4.2 },
  { id: 'flyers_b1_07', book: 'Flyers 1', part: 'Part 2', topic: 'Library Form', transcript: 'The new museum is opposite the old railway station.', durationSec: 4.3 },
  { id: 'flyers_b1_08', book: 'Flyers 1', part: 'Part 2', topic: 'Pet Show', transcript: 'My clever parrot can whistle three funny songs.', durationSec: 4.0 },
  // Part 3: Matching Items & Places
  { id: 'flyers_b1_09', book: 'Flyers 1', part: 'Part 3', topic: 'Birthday Gifts', transcript: 'Uncle Richard bought a silver watch at the airport.', durationSec: 4.3 },
  { id: 'flyers_b1_10', book: 'Flyers 1', part: 'Part 3', topic: 'Lost Things', transcript: 'Katy left her purple gloves inside the school bus.', durationSec: 4.3 },
  { id: 'flyers_b1_11', book: 'Flyers 1', part: 'Part 3', topic: 'Holiday Postcards', transcript: 'Grandma sent a postcard from a sunny mountain village.', durationSec: 4.4 },
  { id: 'flyers_b1_12', book: 'Flyers 1', part: 'Part 3', topic: 'Sports Day', transcript: 'Oliver won the gold medal in the cycling race.', durationSec: 4.3 },
  // Part 4: Short Dialogues
  { id: 'flyers_b1_13', book: 'Flyers 1', part: 'Part 4', topic: 'Weather Plans', transcript: "If it stops raining, we'll play volleyball outside.", durationSec: 4.3 },
  { id: 'flyers_b1_14', book: 'Flyers 1', part: 'Part 4', topic: 'Cooking', transcript: 'We need butter, sugar, and flour for the biscuits.', durationSec: 4.3 },
  { id: 'flyers_b1_15', book: 'Flyers 1', part: 'Part 4', topic: 'Weekend Fun', transcript: 'My cousin wants to climb the hill before lunch.', durationSec: 4.2 },
  { id: 'flyers_b1_16', book: 'Flyers 1', part: 'Part 4', topic: 'Transport', transcript: 'We missed the early train, so we took a taxi.', durationSec: 4.3 },
  // Part 5: Colour & Write
  { id: 'flyers_b1_17', book: 'Flyers 1', part: 'Part 5', topic: 'Colour & Write', transcript: 'Colour the smallest tent next to the river blue.', durationSec: 4.2 },
  { id: 'flyers_b1_18', book: 'Flyers 1', part: 'Part 5', topic: 'Colour & Write', transcript: 'Write the word bridge on the wooden sign, please.', durationSec: 4.2 },
  { id: 'flyers_b1_19', book: 'Flyers 1', part: 'Part 5', topic: 'Colour & Write', transcript: 'Colour the eagle flying above the tall waterfall brown.', durationSec: 4.3 },
  { id: 'flyers_b1_20', book: 'Flyers 1', part: 'Part 5', topic: 'Colour & Write', transcript: 'Please colour the striped flag on the castle yellow.', durationSec: 4.2 },

  // =========================================================================
  // CAMBRIDGE A2 FLYERS 2 (20 clips)
  // =========================================================================
  // Part 1: People & Actions
  { id: 'flyers_b2_01', book: 'Flyers 2', part: 'Part 1', topic: 'Desert Adventure', transcript: 'George is feeding the tall camel beside the tent.', durationSec: 4.2 },
  { id: 'flyers_b2_02', book: 'Flyers 2', part: 'Part 1', topic: 'Beach Day', transcript: 'Holly is building a huge sandcastle with plastic buckets.', durationSec: 4.4 },
  { id: 'flyers_b2_03', book: 'Flyers 2', part: 'Part 1', topic: 'Farm Visit', transcript: 'David is brushing the brown pony behind the wooden gate.', durationSec: 4.4 },
  { id: 'flyers_b2_04', book: 'Flyers 2', part: 'Part 1', topic: 'Picnic Scene', transcript: 'Sarah is pouring orange juice into four paper cups.', durationSec: 4.3 },
  // Part 2: Listen & Write
  { id: 'flyers_b2_05', book: 'Flyers 2', part: 'Part 2', topic: 'Summer Camp', transcript: 'Summer camp starts on Monday the fourteenth of August.', durationSec: 4.4 },
  { id: 'flyers_b2_06', book: 'Flyers 2', part: 'Part 2', topic: 'Football Club', transcript: 'Bring clean trainers and a water bottle every Wednesday.', durationSec: 4.3 },
  { id: 'flyers_b2_07', book: 'Flyers 2', part: 'Part 2', topic: 'Zoo Visit', transcript: 'The wildlife park closes at half past five today.', durationSec: 4.2 },
  { id: 'flyers_b2_08', book: 'Flyers 2', part: 'Part 2', topic: 'Museum Notes', transcript: 'Our guide works in the history department every afternoon.', durationSec: 4.4 },
  // Part 3: Matching
  { id: 'flyers_b2_09', book: 'Flyers 2', part: 'Part 3', topic: 'Souvenirs', transcript: 'Betty found a shiny shell near the rocky cave.', durationSec: 4.2 },
  { id: 'flyers_b2_10', book: 'Flyers 2', part: 'Part 3', topic: 'School Subjects', transcript: 'Michael enjoys geography because he loves drawing world maps.', durationSec: 4.5 },
  { id: 'flyers_b2_11', book: 'Flyers 2', part: 'Part 3', topic: 'Family Jobs', transcript: 'Aunt Helen flies large passenger planes across the ocean.', durationSec: 4.4 },
  { id: 'flyers_b2_12', book: 'Flyers 2', part: 'Part 3', topic: 'Weekend Jobs', transcript: 'Robert helped his grandfather repair the broken garden fence.', durationSec: 4.4 },
  // Part 4: Short Dialogues
  { id: 'flyers_b2_13', book: 'Flyers 2', part: 'Part 4', topic: 'School Concert', transcript: 'The school orchestra will practise in the main hall.', durationSec: 4.2 },
  { id: 'flyers_b2_14', book: 'Flyers 2', part: 'Part 4', topic: 'Health & Rest', transcript: 'You should stay in bed until your cough disappears.', durationSec: 4.3 },
  { id: 'flyers_b2_15', book: 'Flyers 2', part: 'Part 4', topic: 'Shopping', transcript: 'The chemist is right next to the corner bookshop.', durationSec: 4.2 },
  { id: 'flyers_b2_16', book: 'Flyers 2', part: 'Part 4', topic: 'Dinner Time', transcript: 'Dad made vegetable soup and toasted cheese sandwiches tonight.', durationSec: 4.4 },
  // Part 5: Colour & Write
  { id: 'flyers_b2_17', book: 'Flyers 2', part: 'Part 5', topic: 'Colour & Write', transcript: 'Colour the suitcase under the wooden bench dark green.', durationSec: 4.3 },
  { id: 'flyers_b2_18', book: 'Flyers 2', part: 'Part 5', topic: 'Colour & Write', transcript: 'Write the word tickets above the small glass window.', durationSec: 4.2 },
  { id: 'flyers_b2_19', book: 'Flyers 2', part: 'Part 5', topic: 'Colour & Write', transcript: 'Colour the spotted scarf around the snowman bright red.', durationSec: 4.3 },
  { id: 'flyers_b2_20', book: 'Flyers 2', part: 'Part 5', topic: 'Colour & Write', transcript: 'Please colour the football sitting beside the camel orange.', durationSec: 4.3 },

  // =========================================================================
  // CAMBRIDGE A2 FLYERS 3 (20 clips)
  // =========================================================================
  // Part 1: People & Actions
  { id: 'flyers_b3_01', book: 'Flyers 3', part: 'Part 1', topic: 'Music Festival', transcript: 'Lucy is playing the drums on the outdoor stage.', durationSec: 4.2 },
  { id: 'flyers_b3_02', book: 'Flyers 3', part: 'Part 1', topic: 'Circus Show', transcript: 'Frank is laughing at the clown with curly hair.', durationSec: 4.3 },
  { id: 'flyers_b3_03', book: 'Flyers 3', part: 'Part 1', topic: 'Street Market', transcript: 'Grace is buying fresh strawberries from the friendly farmer.', durationSec: 4.4 },
  { id: 'flyers_b3_04', book: 'Flyers 3', part: 'Part 1', topic: 'Classroom Art', transcript: 'Daniel is painting a bright octopus on big paper.', durationSec: 4.3 },
  // Part 2: Listen & Write
  { id: 'flyers_b3_05', book: 'Flyers 3', part: 'Part 2', topic: 'Space Museum', transcript: 'The planetarium show begins at twenty past three.', durationSec: 4.2 },
  { id: 'flyers_b3_06', book: 'Flyers 3', part: 'Part 2', topic: 'Castle Tour', transcript: 'An old stone bridge leads straight to the castle.', durationSec: 4.3 },
  { id: 'flyers_b3_07', book: 'Flyers 3', part: 'Part 2', topic: 'Science Club', transcript: 'We built a model rocket out of recycled cardboard.', durationSec: 4.4 },
  { id: 'flyers_b3_08', book: 'Flyers 3', part: 'Part 2', topic: 'Drama Class', transcript: 'Students must remember their costumes for Friday morning rehearsal.', durationSec: 4.5 },
  // Part 3: Matching
  { id: 'flyers_b3_09', book: 'Flyers 3', part: 'Part 3', topic: 'Instruments', transcript: 'My sister practises the violin every evening after homework.', durationSec: 4.4 },
  { id: 'flyers_b3_10', book: 'Flyers 3', part: 'Part 3', topic: 'Holiday Diary', transcript: 'On Thursday, we sailed across the calm blue lake.', durationSec: 4.2 },
  { id: 'flyers_b3_11', book: 'Flyers 3', part: 'Part 3', topic: 'Dream Jobs', transcript: 'Sam hopes to become a famous wildlife photographer one day.', durationSec: 4.4 },
  { id: 'flyers_b3_12', book: 'Flyers 3', part: 'Part 3', topic: 'Presents', transcript: 'Mum wrapped the wooden chess set in gold paper.', durationSec: 4.3 },
  // Part 4: Short Dialogues
  { id: 'flyers_b3_13', book: 'Flyers 3', part: 'Part 4', topic: 'Camping Trip', transcript: 'Remember to pack a torch before we go camping.', durationSec: 4.2 },
  { id: 'flyers_b3_14', book: 'Flyers 3', part: 'Part 4', topic: 'Airport Check', transcript: 'Our flight to London leaves from gate number twelve.', durationSec: 4.3 },
  { id: 'flyers_b3_15', book: 'Flyers 3', part: 'Part 4', topic: 'Cinema Night', transcript: "The adventure cartoon starts at ten past seven o'clock.", durationSec: 4.5 },
  { id: 'flyers_b3_16', book: 'Flyers 3', part: 'Part 4', topic: 'Library Visit', transcript: 'I borrowed an exciting mystery magazine about sunken treasure.', durationSec: 4.5 },
  // Part 5: Colour & Write
  { id: 'flyers_b3_17', book: 'Flyers 3', part: 'Part 5', topic: 'Colour & Write', transcript: 'Colour the tall drum standing beside the octopus purple.', durationSec: 4.3 },
  { id: 'flyers_b3_18', book: 'Flyers 3', part: 'Part 5', topic: 'Colour & Write', transcript: 'Write the word music on the banner above the stage.', durationSec: 4.2 },
  { id: 'flyers_b3_19', book: 'Flyers 3', part: 'Part 5', topic: 'Colour & Write', transcript: "Colour the star on the astronaut's white helmet silver.", durationSec: 4.4 },
  { id: 'flyers_b3_20', book: 'Flyers 3', part: 'Part 5', topic: 'Colour & Write', transcript: 'Please colour the empty basket near the bakery pink.', durationSec: 4.2 },

  // =========================================================================
  // CAMBRIDGE A2 FLYERS 4 (20 clips)
  // =========================================================================
  // Part 1: People & Actions
  { id: 'flyers_b4_01', book: 'Flyers 4', part: 'Part 1', topic: 'Winter Slope', transcript: 'Charlie is snowboarding down the snowy mountain with goggles.', durationSec: 4.4 },
  { id: 'flyers_b4_02', book: 'Flyers 4', part: 'Part 1', topic: 'Town Square', transcript: 'Chloe is posting a thick envelope into the red postbox.', durationSec: 4.3 },
  { id: 'flyers_b4_03', book: 'Flyers 4', part: 'Part 1', topic: 'Adventure Park', transcript: 'Ben is crossing the rope bridge above the stream.', durationSec: 4.2 },
  { id: 'flyers_b4_04', book: 'Flyers 4', part: 'Part 1', topic: 'School Café', transcript: 'Mia is choosing a slice of chocolate cake happily.', durationSec: 4.3 },
  // Part 2: Listen & Write
  { id: 'flyers_b4_05', book: 'Flyers 4', part: 'Part 2', topic: 'Swimming Club', transcript: 'The indoor swimming pool opens at seven every morning.', durationSec: 4.3 },
  { id: 'flyers_b4_06', book: 'Flyers 4', part: 'Part 2', topic: 'Art Contest', transcript: 'Every pupil may enter two paintings in the competition.', durationSec: 4.4 },
  { id: 'flyers_b4_07', book: 'Flyers 4', part: 'Part 2', topic: 'Book Fair', transcript: 'The school book fair takes place in October.', durationSec: 4.1 },
  { id: 'flyers_b4_08', book: 'Flyers 4', part: 'Part 2', topic: 'Nature Walk', transcript: 'Our teacher asked everyone to wear strong walking boots.', durationSec: 4.4 },
  // Part 3: Matching
  { id: 'flyers_b4_09', book: 'Flyers 4', part: 'Part 3', topic: 'Week Diary', transcript: 'On Tuesday, we visited the aquarium to see the dolphins.', durationSec: 4.3 },
  { id: 'flyers_b4_10', book: 'Flyers 4', part: 'Part 3', topic: 'Baking Club', transcript: 'Jack decorated the honey cupcakes with tiny sugar stars.', durationSec: 4.4 },
  { id: 'flyers_b4_11', book: 'Flyers 4', part: 'Part 3', topic: 'Travel Bags', transcript: 'Ella packed her sunglasses, towel, and camera for the holiday.', durationSec: 4.4 },
  { id: 'flyers_b4_12', book: 'Flyers 4', part: 'Part 3', topic: 'Nature Club', transcript: 'We spotted a sleepy tortoise hiding beneath the leaves.', durationSec: 4.3 },
  // Part 4: Short Dialogues
  { id: 'flyers_b4_13', book: 'Flyers 4', part: 'Part 4', topic: 'Train Station', transcript: 'The express train arrives at platform four in five minutes.', durationSec: 4.3 },
  { id: 'flyers_b4_14', book: 'Flyers 4', part: 'Part 4', topic: 'Bakery Shop', transcript: 'Could I have two loaves of brown bread, please?', durationSec: 4.1 },
  { id: 'flyers_b4_15', book: 'Flyers 4', part: 'Part 4', topic: 'Science Fair', transcript: 'Our volcano project won first prize at the fair.', durationSec: 4.3 },
  { id: 'flyers_b4_16', book: 'Flyers 4', part: 'Part 4', topic: 'Rainy Day', transcript: "Let's finish this giant jigsaw puzzle indoors today.", durationSec: 4.3 },
  // Part 5: Colour & Write
  { id: 'flyers_b4_17', book: 'Flyers 4', part: 'Part 5', topic: 'Colour & Write', transcript: 'Colour the tortoise shell near the snowboard bright green.', durationSec: 4.3 },
  { id: 'flyers_b4_18', book: 'Flyers 4', part: 'Part 5', topic: 'Colour & Write', transcript: 'Write the word winter on the ski shop roof.', durationSec: 4.1 },
  { id: 'flyers_b4_19', book: 'Flyers 4', part: 'Part 5', topic: 'Colour & Write', transcript: 'Colour the smallest rucksack beside the snowman light blue.', durationSec: 4.3 },
  { id: 'flyers_b4_20', book: 'Flyers 4', part: 'Part 5', topic: 'Colour & Write', transcript: 'Please colour the gloves on the wooden chair yellow.', durationSec: 4.2 },
];

export function flyersItemsToMagicBallCards(items: CambridgeFlyersItem[]): MagicBallCard[] {
  return items.map((item) => ({
    id: item.id,
    word: item.transcript,
    media: '🎧',
    clueText: `${item.book} · ${item.part} · ${item.topic}`,
    questionText: `Listen and type what you hear (${item.book} · ${item.part})`,
    speakText: item.transcript,
    audioTranscript: item.transcript,
    audioDurationSec: Math.min(5, Math.max(3, item.durationSec || 4.3)),
    ieltsSection: `${item.book} · ${item.part}`,
    ieltsTopic: item.topic,
    isListeningCard: true,
    isQuestionCard: false,
  }));
}

export const FLYERS_BOOK_TABS: Array<{ id: FlyersBookId; label: string; subtitle: string; badge: string }> = [
  {
    id: 'all',
    label: 'All Flyers Books',
    subtitle: 'Books 1–4 · Parts 1–5',
    badge: `${CAMBRIDGE_FLYERS_LISTENING_ITEMS.length}`,
  },
  {
    id: 'Flyers 1',
    label: 'Flyers 1',
    subtitle: 'Parts 1–5',
    badge: `${CAMBRIDGE_FLYERS_LISTENING_ITEMS.filter((i) => i.book === 'Flyers 1').length}`,
  },
  {
    id: 'Flyers 2',
    label: 'Flyers 2',
    subtitle: 'Parts 1–5',
    badge: `${CAMBRIDGE_FLYERS_LISTENING_ITEMS.filter((i) => i.book === 'Flyers 2').length}`,
  },
  {
    id: 'Flyers 3',
    label: 'Flyers 3',
    subtitle: 'Parts 1–5',
    badge: `${CAMBRIDGE_FLYERS_LISTENING_ITEMS.filter((i) => i.book === 'Flyers 3').length}`,
  },
  {
    id: 'Flyers 4',
    label: 'Flyers 4',
    subtitle: 'Parts 1–5',
    badge: `${CAMBRIDGE_FLYERS_LISTENING_ITEMS.filter((i) => i.book === 'Flyers 4').length}`,
  },
];

export const FLYERS_PART_TABS: Array<{ id: FlyersPartId; label: string }> = [
  { id: 'all', label: 'All Parts' },
  { id: 'Part 1', label: 'Part 1 · People' },
  { id: 'Part 2', label: 'Part 2 · Write Info' },
  { id: 'Part 3', label: 'Part 3 · Matching' },
  { id: 'Part 4', label: 'Part 4 · Dialogues' },
  { id: 'Part 5', label: 'Part 5 · Colour & Write' },
];

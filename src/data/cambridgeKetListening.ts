import { MagicBallCard } from '../utils/magicBallTypes';

export type KetPartId = 'all' | 'Part 1' | 'Part 2' | 'Part 3' | 'Part 4' | 'Part 5';

export interface CambridgeKetItem {
  id: string;
  part: 'Part 1' | 'Part 2' | 'Part 3' | 'Part 4' | 'Part 5';
  topic: string;
  transcript: string;
  durationSec: number; // Strictly 3.5s - 5.0s max at 1x speed
}

/**
 * 60 Cambridge A2 Key (KET) Listening short dictation clips covering all 5 official KET parts:
 * Part 1 (Short Dialogues), Part 2 (Gap-Fill Info), Part 3 (Longer Conversation),
 * Part 4 (Main Idea & Attitude), and Part 5 (Matching People & Items).
 */
export const CAMBRIDGE_KET_LISTENING_ITEMS: CambridgeKetItem[] = [
  // =========================================================================
  // PART 1: Short Everyday Dialogues (12 clips)
  // =========================================================================
  { id: 'ket_p1_01', part: 'Part 1', topic: 'Shopping', transcript: 'The blue jacket is cheaper than the black coat.', durationSec: 4.1 },
  { id: 'ket_p1_02', part: 'Part 1', topic: 'Transport', transcript: 'The train to Oxford leaves from platform four today.', durationSec: 4.3 },
  { id: 'ket_p1_03', part: 'Part 1', topic: 'Weather', transcript: 'Take an umbrella because it might rain this afternoon.', durationSec: 4.3 },
  { id: 'ket_p1_04', part: 'Part 1', topic: 'Meeting Time', transcript: "Let's meet outside the cinema at half past six.", durationSec: 4.3 },
  { id: 'ket_p1_05', part: 'Part 1', topic: 'Food & Café', transcript: "I'd like a cheese sandwich and an apple juice, please.", durationSec: 4.3 },
  { id: 'ket_p1_06', part: 'Part 1', topic: 'Weekend Plans', transcript: "We're going cycling by the river on Sunday morning.", durationSec: 4.4 },
  { id: 'ket_p1_07', part: 'Part 1', topic: 'Directions', transcript: 'Turn left at the post office and walk straight ahead.', durationSec: 4.4 },
  { id: 'ket_p1_08', part: 'Part 1', topic: 'School Day', transcript: 'Our science lesson has moved to room twelve upstairs.', durationSec: 4.3 },
  { id: 'ket_p1_09', part: 'Part 1', topic: 'Sports', transcript: 'Daniel hurt his ankle during the football match yesterday.', durationSec: 4.4 },
  { id: 'ket_p1_10', part: 'Part 1', topic: 'Home Life', transcript: 'Please put the clean plates inside the kitchen cupboard.', durationSec: 4.3 },
  { id: 'ket_p1_11', part: 'Part 1', topic: 'Cinema Trip', transcript: 'The comedy film starts twenty minutes after the cartoon.', durationSec: 4.3 },
  { id: 'ket_p1_12', part: 'Part 1', topic: 'Birthday Plan', transcript: 'Hannah wants to buy a silver bracelet for her sister.', durationSec: 4.4 },

  // =========================================================================
  // PART 2: Gap-Fill Information (Dates, Prices, Places, Times) (12 clips)
  // =========================================================================
  { id: 'ket_p2_01', part: 'Part 2', topic: 'Museum Hours', transcript: 'The city museum opens every morning at nine fifteen.', durationSec: 4.3 },
  { id: 'ket_p2_02', part: 'Part 2', topic: 'Ticket Price', transcript: 'Student tickets cost eight pounds fifty at the entrance.', durationSec: 4.4 },
  { id: 'ket_p2_03', part: 'Part 2', topic: 'Music Club', transcript: 'Guitar lessons take place every Wednesday in the hall.', durationSec: 4.3 },
  { id: 'ket_p2_04', part: 'Part 2', topic: 'Summer Camp', transcript: 'The summer sports camp begins on the twelfth of July.', durationSec: 4.4 },
  { id: 'ket_p2_05', part: 'Part 2', topic: 'Coach Trip', transcript: 'Our school coach returns to the car park at five.', durationSec: 4.4 },
  { id: 'ket_p2_06', part: 'Part 2', topic: 'Library Card', transcript: 'You can borrow six books for three weeks for free.', durationSec: 4.3 },
  { id: 'ket_p2_07', part: 'Part 2', topic: 'Cooking Class', transcript: 'Bring a clean apron and two large wooden spoons.', durationSec: 4.2 },
  { id: 'ket_p2_08', part: 'Part 2', topic: 'Zoo Visit', transcript: 'The penguin feeding show starts right next to the lake.', durationSec: 4.4 },
  { id: 'ket_p2_09', part: 'Part 2', topic: 'Swimming Pool', transcript: 'The indoor swimming pool closes early on Friday evening.', durationSec: 4.4 },
  { id: 'ket_p2_10', part: 'Part 2', topic: 'Bookshop', transcript: 'The new bookshop is opposite the central bus station.', durationSec: 4.3 },
  { id: 'ket_p2_11', part: 'Part 2', topic: 'Art Exhibition', transcript: 'Call reception before Thursday to book a free guided tour.', durationSec: 4.5 },
  { id: 'ket_p2_12', part: 'Part 2', topic: 'Photography Club', transcript: 'Send your best nature photo to our school website.', durationSec: 4.3 },

  // =========================================================================
  // PART 3: Longer Conversation (Hobbies, Trips, Daily Life) (12 clips)
  // =========================================================================
  { id: 'ket_p3_01', part: 'Part 3', topic: 'New Hobby', transcript: 'I started learning Spanish because my cousins live in Madrid.', durationSec: 4.6 },
  { id: 'ket_p3_02', part: 'Part 3', topic: 'School Concert', transcript: 'Everyone practised hard, so the concert sounded really amazing.', durationSec: 4.5 },
  { id: 'ket_p3_03', part: 'Part 3', topic: 'Camping Trip', transcript: 'We slept in two small tents near a quiet forest.', durationSec: 4.4 },
  { id: 'ket_p3_04', part: 'Part 3', topic: 'Part-Time Job', transcript: 'My older brother works in a bakery every Saturday morning.', durationSec: 4.5 },
  { id: 'ket_p3_05', part: 'Part 3', topic: 'Favourite Subject', transcript: 'Geography is my favourite lesson because I love reading maps.', durationSec: 4.5 },
  { id: 'ket_p3_06', part: 'Part 3', topic: 'Holiday Hotel', transcript: 'Our hotel room had a sunny balcony facing the beach.', durationSec: 4.5 },
  { id: 'ket_p3_07', part: 'Part 3', topic: 'Bike Ride', transcript: 'We stopped at a village café for hot chocolate and cake.', durationSec: 4.5 },
  { id: 'ket_p3_08', part: 'Part 3', topic: 'New Phone', transcript: 'Her new phone takes very clear pictures in the dark.', durationSec: 4.4 },
  { id: 'ket_p3_09', part: 'Part 3', topic: 'Tennis Match', transcript: 'The tennis coach showed us how to serve much faster.', durationSec: 4.4 },
  { id: 'ket_p3_10', part: 'Part 3', topic: 'Library Study', transcript: 'Studying in the library is much quieter than at home.', durationSec: 4.4 },
  { id: 'ket_p3_11', part: 'Part 3', topic: 'Pet Dog', transcript: 'Our puppy loves chasing yellow tennis balls across the garden.', durationSec: 4.5 },
  { id: 'ket_p3_12', part: 'Part 3', topic: 'City Visit', transcript: 'We walked across three historic bridges during our afternoon tour.', durationSec: 4.5 },

  // =========================================================================
  // PART 4: Main Idea & Speaker Attitude (12 clips)
  // =========================================================================
  { id: 'ket_p4_01', part: 'Part 4', topic: 'Doctor Advice', transcript: 'You should drink plenty of water and rest for two days.', durationSec: 4.5 },
  { id: 'ket_p4_02', part: 'Part 4', topic: 'Shop Announcement', transcript: "All winter scarves are half price until six o'clock.", durationSec: 4.4 },
  { id: 'ket_p4_03', part: 'Part 4', topic: 'Teacher Message', transcript: 'Remember to hand in your history project before Friday lunch.', durationSec: 4.5 },
  { id: 'ket_p4_04', part: 'Part 4', topic: 'Restaurant Review', transcript: 'The waiters were friendly, although the soup was too salty.', durationSec: 4.5 },
  { id: 'ket_p4_05', part: 'Part 4', topic: 'Train Delay', transcript: 'Passengers must wait ten minutes because of heavy fog ahead.', durationSec: 4.5 },
  { id: 'ket_p4_06', part: 'Part 4', topic: 'Film Opinion', transcript: 'The adventure film was exciting, but the ending felt rushed.', durationSec: 4.5 },
  { id: 'ket_p4_07', part: 'Part 4', topic: 'Phone Message', transcript: 'Sorry I missed your call, I was at swimming practice.', durationSec: 4.4 },
  { id: 'ket_p4_08', part: 'Part 4', topic: 'Museum Rule', transcript: 'Visitors are asked not to touch any paintings on display.', durationSec: 4.5 },
  { id: 'ket_p4_09', part: 'Part 4', topic: 'Weather Forecast', transcript: 'Strong winds will clear away the clouds by tomorrow morning.', durationSec: 4.5 },
  { id: 'ket_p4_10', part: 'Part 4', topic: 'Book Club', transcript: 'Most students agreed the mystery novel was very easy to read.', durationSec: 4.6 },
  { id: 'ket_p4_11', part: 'Part 4', topic: 'Gym Notice', transcript: 'Please wear clean indoor trainers inside the new sports hall.', durationSec: 4.5 },
  { id: 'ket_p4_12', part: 'Part 4', topic: 'Travel Tip', transcript: 'Booking your coach seat online saves time at the station.', durationSec: 4.5 },

  // =========================================================================
  // PART 5: Matching People, Gifts & Activities (12 clips)
  // =========================================================================
  { id: 'ket_p5_01', part: 'Part 5', topic: 'Family Gifts', transcript: 'Grandpa was delighted with his warm woollen winter scarf.', durationSec: 4.4 },
  { id: 'ket_p5_02', part: 'Part 5', topic: 'Class Jobs', transcript: 'Lucy offered to design colourful posters for the school fair.', durationSec: 4.5 },
  { id: 'ket_p5_03', part: 'Part 5', topic: 'Weekend Sports', transcript: 'Jack prefers rock climbing while his sister enjoys horse riding.', durationSec: 4.5 },
  { id: 'ket_p5_04', part: 'Part 5', topic: 'Picnic Food', transcript: 'Maria baked twelve lemon cupcakes for our Saturday class picnic.', durationSec: 4.5 },
  { id: 'ket_p5_05', part: 'Part 5', topic: 'Holiday Souvenirs', transcript: 'Tom bought a painted wooden bowl at the street market.', durationSec: 4.4 },
  { id: 'ket_p5_06', part: 'Part 5', topic: 'After-School Clubs', transcript: 'Sam joined the chess club because his best friend plays.', durationSec: 4.4 },
  { id: 'ket_p5_07', part: 'Part 5', topic: 'Room Colours', transcript: 'We painted the small guest bedroom a pale green colour.', durationSec: 4.4 },
  { id: 'ket_p5_08', part: 'Part 5', topic: 'Music Instruments', transcript: 'Chloe plays the violin in the town youth orchestra.', durationSec: 4.3 },
  { id: 'ket_p5_09', part: 'Part 5', topic: 'School Subjects', transcript: 'Ben spends extra hours studying computer coding after school.', durationSec: 4.4 },
  { id: 'ket_p5_10', part: 'Part 5', topic: 'Holiday Plans', transcript: 'Aunt Helen is flying to Greece to visit ancient ruins.', durationSec: 4.5 },
  { id: 'ket_p5_11', part: 'Part 5', topic: 'Clothes Shopping', transcript: 'Noah picked a comfortable pair of brown leather walking boots.', durationSec: 4.5 },
  { id: 'ket_p5_12', part: 'Part 5', topic: 'Party Help', transcript: 'Grace arranged fresh flowers on every table in the garden.', durationSec: 4.5 },
];

export const KET_PART_TABS: { id: KetPartId; label: string; shortDesc: string }[] = [
  { id: 'all', label: 'All Parts', shortDesc: 'All 60 KET clips' },
  { id: 'Part 1', label: 'Part 1 · Dialogues', shortDesc: 'Everyday short clips' },
  { id: 'Part 2', label: 'Part 2 · Gap-Fill', shortDesc: 'Dates, prices & places' },
  { id: 'Part 3', label: 'Part 3 · Conversation', shortDesc: 'Hobbies & daily plans' },
  { id: 'Part 4', label: 'Part 4 · Main Idea', shortDesc: 'Attitudes & notices' },
  { id: 'Part 5', label: 'Part 5 · Matching', shortDesc: 'People, items & clubs' },
];

export function ketItemsToMagicBallCards(items: CambridgeKetItem[]): MagicBallCard[] {
  return items.map((item) => ({
    id: item.id,
    word: item.transcript,
    media: '🎧',
    clueText: `KET · ${item.part} · ${item.topic}`,
    questionText: `Listen and type what you hear (KET · ${item.part})`,
    speakText: item.transcript,
    audioTranscript: item.transcript,
    audioDurationSec: Math.min(5, Math.max(3, item.durationSec || 4.4)),
    ieltsSection: `KET · ${item.part}`,
    ieltsTopic: item.topic,
    isListeningCard: true,
    isQuestionCard: false,
  }));
}

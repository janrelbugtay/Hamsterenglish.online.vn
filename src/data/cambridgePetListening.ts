import { MagicBallCard } from '../utils/magicBallTypes';

export type PetPartId = 'all' | 'Part 1' | 'Part 2' | 'Part 3' | 'Part 4';

export interface CambridgePetItem {
  id: string;
  part: 'Part 1' | 'Part 2' | 'Part 3' | 'Part 4';
  topic: string;
  transcript: string;
  durationSec: number; // Strictly 3.8s - 5.2s max at 1x speed
}

/**
 * 60 Cambridge B1 Preliminary (PET) Listening short dictation clips covering all 4 official PET parts:
 * Part 1 (Everyday Situations), Part 2 (Attitudes & Opinions),
 * Part 3 (Notes & Announcements), and Part 4 (Radio Interviews).
 */
export const CAMBRIDGE_PET_LISTENING_ITEMS: CambridgePetItem[] = [
  // =========================================================================
  // PART 1: Everyday Situations & Visual Contexts (15 clips)
  // =========================================================================
  { id: 'pet_p1_01', part: 'Part 1', topic: 'Travel Change', transcript: 'We decided to catch the ferry instead of driving through traffic.', durationSec: 4.7 },
  { id: 'pet_p1_02', part: 'Part 1', topic: 'Lost Item', transcript: 'She realised her leather wallet was still on the kitchen counter.', durationSec: 4.7 },
  { id: 'pet_p1_03', part: 'Part 1', topic: 'Weather Shift', transcript: 'Although the morning looked cloudy, the afternoon turned bright and sunny.', durationSec: 4.8 },
  { id: 'pet_p1_04', part: 'Part 1', topic: 'Gift Choice', transcript: 'He exchanged the woollen jumper for a lightweight waterproof jacket.', durationSec: 4.7 },
  { id: 'pet_p1_05', part: 'Part 1', topic: 'Café Order', transcript: 'They shared a plate of warm pastries before walking to the gallery.', durationSec: 4.8 },
  { id: 'pet_p1_06', part: 'Part 1', topic: 'Appointment', transcript: 'The dentist moved my check-up from Tuesday morning to Thursday afternoon.', durationSec: 4.9 },
  { id: 'pet_p1_07', part: 'Part 1', topic: 'Concert Seat', transcript: 'Our balcony seats offered a wonderful view of the entire orchestra.', durationSec: 4.8 },
  { id: 'pet_p1_08', part: 'Part 1', topic: 'Room Setup', transcript: 'Moving the wooden desk beside the window gave us far more light.', durationSec: 4.8 },
  { id: 'pet_p1_09', part: 'Part 1', topic: 'Outdoor Sport', transcript: 'Because the sea was too rough, we hired bicycles along the coast.', durationSec: 4.8 },
  { id: 'pet_p1_10', part: 'Part 1', topic: 'Train Station', transcript: 'Passengers heading north should change trains at the next junction.', durationSec: 4.6 },
  { id: 'pet_p1_11', part: 'Part 1', topic: 'Photography', transcript: 'She waited patiently until the golden sunset reflected across the harbour.', durationSec: 4.9 },
  { id: 'pet_p1_12', part: 'Part 1', topic: 'Library Desk', transcript: 'You must return reference dictionaries before the library closes tonight.', durationSec: 4.7 },
  { id: 'pet_p1_13', part: 'Part 1', topic: 'Art Class', transcript: 'Everyone sketched the stone fountain using charcoal and thick white paper.', durationSec: 4.8 },
  { id: 'pet_p1_14', part: 'Part 1', topic: 'Weekend Market', transcript: 'We discovered handmade ceramic mugs at a stall near the fountain.', durationSec: 4.8 },
  { id: 'pet_p1_15', part: 'Part 1', topic: 'Cooking Plan', transcript: 'Remember to preheat the oven before mixing the fresh herbs together.', durationSec: 4.7 },

  // =========================================================================
  // PART 2: Attitudes, Feelings & Opinions (15 clips)
  // =========================================================================
  { id: 'pet_p2_01', part: 'Part 2', topic: 'Film Review', transcript: 'I expected the documentary to be dull, yet it kept me fascinated.', durationSec: 4.8 },
  { id: 'pet_p2_02', part: 'Part 2', topic: 'New Course', transcript: 'Practising with friendly classmates quickly reduced my fear of speaking aloud.', durationSec: 4.9 },
  { id: 'pet_p2_03', part: 'Part 2', topic: 'Work Experience', transcript: 'Working at the local animal shelter taught me patience and teamwork.', durationSec: 4.8 },
  { id: 'pet_p2_04', part: 'Part 2', topic: 'City Living', transcript: 'Living in the city centre is convenient, even though street noise can be tiring.', durationSec: 4.8 },
  { id: 'pet_p2_05', part: 'Part 2', topic: 'Online Study', transcript: 'Recorded lectures help me review difficult grammar rules at my own pace.', durationSec: 4.9 },
  { id: 'pet_p2_06', part: 'Part 2', topic: 'Team Sport', transcript: 'Losing the final match motivated our team to train even smarter.', durationSec: 4.7 },
  { id: 'pet_p2_07', part: 'Part 2', topic: 'Book Opinion', transcript: 'The opening chapters moved slowly before the mystery became truly gripping.', durationSec: 4.8 },
  { id: 'pet_p2_08', part: 'Part 2', topic: 'Museum Exhibit', transcript: 'Interactive displays made ancient history feel alive for younger visitors.', durationSec: 4.8 },
  { id: 'pet_p2_09', part: 'Part 2', topic: 'Travel Advice', transcript: 'Packing lighter luggage made catching connecting flights much less stressful.', durationSec: 4.8 },
  { id: 'pet_p2_10', part: 'Part 2', topic: 'Music Festival', transcript: 'The live sound quality impressed everyone despite the sudden afternoon rain.', durationSec: 4.9 },
  { id: 'pet_p2_11', part: 'Part 2', topic: 'Cycling Commute', transcript: 'Cycling to college saves money and keeps me energetic every morning.', durationSec: 4.7 },
  { id: 'pet_p2_12', part: 'Part 2', topic: 'Group Project', transcript: 'Dividing the research fairly allowed us to finish two days early.', durationSec: 4.7 },
  { id: 'pet_p2_13', part: 'Part 2', topic: 'Cooking Hobby', transcript: 'Following traditional recipes helped me appreciate fresh seasonal ingredients.', durationSec: 4.8 },
  { id: 'pet_p2_14', part: 'Part 2', topic: 'Volunteer Day', transcript: 'Planting native trees along the riverbank gave the whole neighbourhood pride.', durationSec: 4.9 },
  { id: 'pet_p2_15', part: 'Part 2', topic: 'Drama Club', transcript: 'Performing on stage boosted my confidence during school presentations too.', durationSec: 4.8 },

  // =========================================================================
  // PART 3: Notes, Guided Tours & Announcements (15 clips)
  // =========================================================================
  { id: 'pet_p3_01', part: 'Part 3', topic: 'Castle Tour', transcript: 'Guided tours of the medieval tower depart every hour from the courtyard.', durationSec: 4.9 },
  { id: 'pet_p3_02', part: 'Part 3', topic: 'Science Fair', transcript: 'Students wishing to enter the robotics contest must register by Wednesday.', durationSec: 4.9 },
  { id: 'pet_p3_03', part: 'Part 3', topic: 'Nature Reserve', transcript: 'Please stay on the marked trails to protect nesting seabirds nearby.', durationSec: 4.8 },
  { id: 'pet_p3_04', part: 'Part 3', topic: 'Writing Workshop', transcript: 'The creative writing workshop includes free notebooks and afternoon refreshments.', durationSec: 4.9 },
  { id: 'pet_p3_05', part: 'Part 3', topic: 'Botanical Garden', transcript: 'The glass conservatory houses rare tropical orchids from South America.', durationSec: 4.8 },
  { id: 'pet_p3_06', part: 'Part 3', topic: 'Charity Run', transcript: 'Every runner receives a numbered vest and a bottle of mineral water.', durationSec: 4.8 },
  { id: 'pet_p3_07', part: 'Part 3', topic: 'Art Competition', transcript: 'Winning entries will be displayed in the town hall throughout October.', durationSec: 4.8 },
  { id: 'pet_p3_08', part: 'Part 3', topic: 'Ferry Timetable', transcript: 'During winter months, the island ferry operates only three times daily.', durationSec: 4.8 },
  { id: 'pet_p3_09', part: 'Part 3', topic: 'Cooking Demo', transcript: 'Chef Morales will demonstrate homemade pasta techniques on the main stage.', durationSec: 4.9 },
  { id: 'pet_p3_10', part: 'Part 3', topic: 'Youth Hostel', transcript: 'Breakfast is served in the sunlit dining room until nine thirty.', durationSec: 4.7 },
  { id: 'pet_p3_11', part: 'Part 3', topic: 'Planetarium', transcript: 'Tonight our telescope session focuses on Saturn and its bright rings.', durationSec: 4.8 },
  { id: 'pet_p3_12', part: 'Part 3', topic: 'Film Festival', transcript: 'Discounted festival passes are available online for students under eighteen.', durationSec: 4.9 },
  { id: 'pet_p3_13', part: 'Part 3', topic: 'Bike Rental', transcript: 'Helmets and repair kits are included free with every weekend bicycle hire.', durationSec: 4.9 },
  { id: 'pet_p3_14', part: 'Part 3', topic: 'Sailing Lesson', transcript: 'Beginners will practise steering small boats across the sheltered bay first.', durationSec: 4.9 },
  { id: 'pet_p3_15', part: 'Part 3', topic: 'Heritage Railway', transcript: 'The restored steam locomotive crosses three stone viaducts along the valley.', durationSec: 5.0 },

  // =========================================================================
  // PART 4: Radio Interviews (Careers, Adventures, Environment) (15 clips)
  // =========================================================================
  { id: 'pet_p4_01', part: 'Part 4', topic: 'Wildlife Filmmaker', transcript: 'Filming snow leopards required camping quietly in freezing mountain valleys.', durationSec: 4.9 },
  { id: 'pet_p4_02', part: 'Part 4', topic: 'Young Baker', transcript: 'My grandmother first inspired me to experiment with sourdough bread recipes.', durationSec: 4.9 },
  { id: 'pet_p4_03', part: 'Part 4', topic: 'Ocean Biologist', transcript: 'Coral reefs recover much faster when local communities reduce plastic waste.', durationSec: 4.9 },
  { id: 'pet_p4_04', part: 'Part 4', topic: 'App Designer', transcript: 'Listening carefully to user feedback helped us simplify the navigation menu.', durationSec: 4.9 },
  { id: 'pet_p4_05', part: 'Part 4', topic: 'Mountain Guide', transcript: 'Checking the alpine weather report every dawn keeps our climbers safe.', durationSec: 4.8 },
  { id: 'pet_p4_06', part: 'Part 4', topic: 'Violin Maker', transcript: 'Selecting aged spruce wood makes a noticeable difference to the tone.', durationSec: 4.8 },
  { id: 'pet_p4_07', part: 'Part 4', topic: 'Urban Gardener', transcript: 'Turning unused rooftops into vegetable gardens lowers summer building heat.', durationSec: 4.9 },
  { id: 'pet_p4_08', part: 'Part 4', topic: 'Book Illustrator', transcript: 'I still sketch my character ideas with pencils before scanning them digitally.', durationSec: 5.0 },
  { id: 'pet_p4_09', part: 'Part 4', topic: 'Archaeologist', transcript: 'Discovering intact pottery shards tells us how ancient villagers cooked meals.', durationSec: 4.9 },
  { id: 'pet_p4_10', part: 'Part 4', topic: 'Solar Engineer', transcript: 'Modern battery storage lets remote villages keep lights on after sunset.', durationSec: 4.9 },
  { id: 'pet_p4_11', part: 'Part 4', topic: 'Radio Host', transcript: 'Conducting live interviews taught me to listen closely rather than interrupt.', durationSec: 4.9 },
  { id: 'pet_p4_12', part: 'Part 4', topic: 'Travel Writer', transcript: 'Taking regional buses lets me meet locals and hear unforgettable stories.', durationSec: 4.9 },
  { id: 'pet_p4_13', part: 'Part 4', topic: 'Robotics Coach', transcript: 'Students learn the most when their first prototype fails during testing.', durationSec: 4.8 },
  { id: 'pet_p4_14', part: 'Part 4', topic: 'Museum Curator', transcript: 'Restoring fragile silk costumes demands steady hands and gentle lighting.', durationSec: 4.8 },
  { id: 'pet_p4_15', part: 'Part 4', topic: 'Marathon Runner', transcript: 'Consistent sleep and steady hydration mattered more than running extra miles.', durationSec: 4.9 },
];

export const PET_PART_TABS: { id: PetPartId; label: string; shortDesc: string }[] = [
  { id: 'all', label: 'All Parts', shortDesc: 'All 60 PET clips' },
  { id: 'Part 1', label: 'Part 1 · Situations', shortDesc: 'Everyday short clips' },
  { id: 'Part 2', label: 'Part 2 · Attitudes', shortDesc: 'Opinions & feelings' },
  { id: 'Part 3', label: 'Part 3 · Notes', shortDesc: 'Tours & announcements' },
  { id: 'Part 4', label: 'Part 4 · Interview', shortDesc: 'Radio interviews' },
];

export function petItemsToMagicBallCards(items: CambridgePetItem[]): MagicBallCard[] {
  return items.map((item) => ({
    id: item.id,
    word: item.transcript,
    media: '🎧',
    clueText: `PET · ${item.part} · ${item.topic}`,
    questionText: `Listen and type what you hear (PET · ${item.part})`,
    speakText: item.transcript,
    audioTranscript: item.transcript,
    audioDurationSec: Math.min(5.2, Math.max(3.5, item.durationSec || 4.8)),
    ieltsSection: `PET · ${item.part}`,
    ieltsTopic: item.topic,
    isListeningCard: true,
    isQuestionCard: false,
  }));
}

import { MagicBallCard } from '../utils/magicBallTypes';

export type IeltsSectionId = 'all' | 'Section 1' | 'Section 2' | 'Section 3' | 'Section 4';

export interface CambridgeIeltsItem {
  id: string;
  section: 'Section 1' | 'Section 2' | 'Section 3' | 'Section 4';
  topic: string;
  transcript: string;
  durationSec: number; // Strictly 3.5s - 5.0s max when spoken at 1x speed
}

/**
 * 70 original Cambridge IELTS Listening-style short dictation sentences (4-5s max each)
 * covering Section 1 (Everyday Social), Section 2 (Local Tours & Facilities),
 * Section 3 (University Discussions), and Section 4 (Academic Lectures).
 */
export const CAMBRIDGE_IELTS_LISTENING_ITEMS: CambridgeIeltsItem[] = [
  // Section 1: Everyday Conversations (Bookings, Dates, Prices, Addresses, Forms) - 18 items
  { id: 'ielts_s1_01', section: 'Section 1', topic: 'Booking & Dates', transcript: 'We arrive on Tuesday the twelfth of May.', durationSec: 4 },
  { id: 'ielts_s1_02', section: 'Section 1', topic: 'Spelling & Address', transcript: 'Could you spell the street name for me, please?', durationSec: 4 },
  { id: 'ielts_s1_03', section: 'Section 1', topic: 'Payments & Deposits', transcript: 'The deposit of fifty dollars is strictly non-refundable.', durationSec: 4.5 },
  { id: 'ielts_s1_04', section: 'Section 1', topic: 'Registration', transcript: 'Please fill out this registration form before leaving.', durationSec: 4 },
  { id: 'ielts_s1_05', section: 'Section 1', topic: 'Hotel Enquiry', transcript: 'Breakfast is served from seven until half past nine.', durationSec: 4.5 },
  { id: 'ielts_s1_06', section: 'Section 1', topic: 'Conference Room', transcript: 'The conference room is booked for Tuesday afternoon.', durationSec: 4 },
  { id: 'ielts_s1_07', section: 'Section 1', topic: 'Deadlines', transcript: 'Submit your application before Friday the twenty-second.', durationSec: 4.5 },
  { id: 'ielts_s1_08', section: 'Section 1', topic: 'Rental Flat', transcript: 'Monthly rent includes water, heating, and wireless internet.', durationSec: 4.5 },
  { id: 'ielts_s1_09', section: 'Section 1', topic: 'Club Membership', transcript: 'Annual membership costs eighty pounds for new students.', durationSec: 4.5 },
  { id: 'ielts_s1_10', section: 'Section 1', topic: 'Appointments', transcript: 'Our morning appointment was delayed until eleven thirty.', durationSec: 4 },
  { id: 'ielts_s1_11', section: 'Section 1', topic: 'Travel Ticket', transcript: 'Your return ticket departs from platform number six.', durationSec: 4 },
  { id: 'ielts_s1_12', section: 'Section 1', topic: 'Phone Contact', transcript: 'Call the reception desk to confirm your reservation.', durationSec: 4 },
  { id: 'ielts_s1_13', section: 'Section 1', topic: 'Parking Pass', transcript: 'Free parking is available behind the main hotel.', durationSec: 4 },
  { id: 'ielts_s1_14', section: 'Section 1', topic: 'Library Card', transcript: 'Bring your passport photo to collect a library card.', durationSec: 4.5 },
  { id: 'ielts_s1_15', section: 'Section 1', topic: 'Delivery Info', transcript: 'The parcel will arrive next Wednesday before noon.', durationSec: 4 },
  { id: 'ielts_s1_16', section: 'Section 1', topic: 'Course Fees', transcript: 'Textbooks are included in the total course fee.', durationSec: 4 },
  { id: 'ielts_s1_17', section: 'Section 1', topic: 'Weekend Slot', transcript: 'We have an opening on Saturday the first of July.', durationSec: 4.5 },
  { id: 'ielts_s1_18', section: 'Section 1', topic: 'Email Check', transcript: "I'll send the updated timetable by email tonight.", durationSec: 4 },

  // Section 2: Everyday Monologues (Tours, Facilities, Maps, Schedules) - 17 items
  { id: 'ielts_s2_01', section: 'Section 2', topic: 'Park Directions', transcript: 'Keep to the left path to avoid the muddy area.', durationSec: 4.5 },
  { id: 'ielts_s2_02', section: 'Section 2', topic: 'Museum Guide', transcript: 'Audio guides are available at the main reception desk.', durationSec: 4.5 },
  { id: 'ielts_s2_03', section: 'Section 2', topic: 'Opening Hours', transcript: "The exhibition closes sharply at five o'clock today.", durationSec: 4.5 },
  { id: 'ielts_s2_04', section: 'Section 2', topic: 'Safety Rules', transcript: 'Visitors must wear protective helmets inside the zone.', durationSec: 4.5 },
  { id: 'ielts_s2_05', section: 'Section 2', topic: 'Campus Map', transcript: 'The café sits directly opposite the north entrance.', durationSec: 4 },
  { id: 'ielts_s2_06', section: 'Section 2', topic: 'Transport', transcript: 'Shuttle buses leave the station every fifteen minutes.', durationSec: 4.5 },
  { id: 'ielts_s2_07', section: 'Section 2', topic: 'Renovations', transcript: 'The swimming pool will remain closed for repairs.', durationSec: 4 },
  { id: 'ielts_s2_08', section: 'Section 2', topic: 'Guided Tour', transcript: 'Please meet your tour guide beside the old fountain.', durationSec: 4.5 },
  { id: 'ielts_s2_09', section: 'Section 2', topic: 'Gift Shop', transcript: 'Postcards and maps are sold near the exit gate.', durationSec: 4 },
  { id: 'ielts_s2_10', section: 'Section 2', topic: 'Community Centre', transcript: 'Evening yoga classes take place in room four.', durationSec: 4 },
  { id: 'ielts_s2_11', section: 'Section 2', topic: 'Nature Reserve', transcript: 'Turn right after the bridge towards the bird tower.', durationSec: 4.5 },
  { id: 'ielts_s2_12', section: 'Section 2', topic: 'Theatre Show', transcript: 'Photography is not permitted during the live performance.', durationSec: 4.5 },
  { id: 'ielts_s2_13', section: 'Section 2', topic: 'Resort Welcome', transcript: 'Towels can be borrowed from the poolside office.', durationSec: 4 },
  { id: 'ielts_s2_14', section: 'Section 2', topic: 'Recycling Area', transcript: 'Sort glass bottles and paper into separate bins.', durationSec: 4 },
  { id: 'ielts_s2_15', section: 'Section 2', topic: 'Bike Hire', transcript: 'Bicycle lockers are located next to the tennis courts.', durationSec: 4.5 },
  { id: 'ielts_s2_16', section: 'Section 2', topic: 'Ticket Office', transcript: 'Children under twelve receive free entry on Sundays.', durationSec: 4.5 },
  { id: 'ielts_s2_17', section: 'Section 2', topic: 'First Aid', transcript: 'The medical tent stands beside the southern car park.', durationSec: 4.5 },

  // Section 3: Educational Discussions (Projects, Feedback, Library, Research) - 17 items
  { id: 'ielts_s3_01', section: 'Section 3', topic: 'Bibliography', transcript: 'Your bibliography needs at least four more sources.', durationSec: 4.5 },
  { id: 'ielts_s3_02', section: 'Section 3', topic: 'Study Meeting', transcript: "Let's meet in the library seminar room tomorrow.", durationSec: 4 },
  { id: 'ielts_s3_03', section: 'Section 3', topic: 'Research Scope', transcript: 'The professor suggested narrowing down our research scope.', durationSec: 4.5 },
  { id: 'ielts_s3_04', section: 'Section 3', topic: 'Survey Data', transcript: 'Did you manage to evaluate the survey data yet?', durationSec: 4.5 },
  { id: 'ielts_s3_05', section: 'Section 3', topic: 'Essay Draft', transcript: 'Please revise the introduction before submitting your draft.', durationSec: 4.5 },
  { id: 'ielts_s3_06', section: 'Section 3', topic: 'Group Slides', transcript: 'We should add clear labels to every chart.', durationSec: 4 },
  { id: 'ielts_s3_07', section: 'Section 3', topic: 'Lab Report', transcript: 'Compare your results with the previous experiment.', durationSec: 4 },
  { id: 'ielts_s3_08', section: 'Section 3', topic: 'Tutor Feedback', transcript: 'Your conclusion needs stronger evidence from the study.', durationSec: 4.5 },
  { id: 'ielts_s3_09', section: 'Section 3', topic: 'Case Study', transcript: 'Both students decided to interview local shop owners.', durationSec: 4.5 },
  { id: 'ielts_s3_10', section: 'Section 3', topic: 'Course Choice', transcript: 'That module focuses mainly on digital marketing skills.', durationSec: 4.5 },
  { id: 'ielts_s3_11', section: 'Section 3', topic: 'Reading List', transcript: 'Chapter three explains the basic research method clearly.', durationSec: 4.5 },
  { id: 'ielts_s3_12', section: 'Section 3', topic: 'Presentation', transcript: 'Each speaker has four minutes to present findings.', durationSec: 4 },
  { id: 'ielts_s3_13', section: 'Section 3', topic: 'Data Sample', transcript: 'Our sample size was too small for accuracy.', durationSec: 4 },
  { id: 'ielts_s3_14', section: 'Section 3', topic: 'Fieldwork', transcript: 'Heavy rain delayed our outdoor fieldwork on Monday.', durationSec: 4.5 },
  { id: 'ielts_s3_15', section: 'Section 3', topic: 'Time Plan', transcript: 'Finish the questionnaire before the mid-term break.', durationSec: 4 },
  { id: 'ielts_s3_16', section: 'Section 3', topic: 'Reference Check', transcript: 'Double-check the publication dates of all articles.', durationSec: 4.5 },
  { id: 'ielts_s3_17', section: 'Section 3', topic: 'Placement', transcript: 'The work placement lasts for six consecutive weeks.', durationSec: 4.5 },

  // Section 4: Academic Lectures (Science, Environment, History, Tech) - 18 items
  { id: 'ielts_s4_01', section: 'Section 4', topic: 'Urban Climate', transcript: 'Urban growth drastically alters local weather patterns.', durationSec: 4 },
  { id: 'ielts_s4_02', section: 'Section 4', topic: 'Archaeology', transcript: 'These artefacts date back to the late Bronze Age.', durationSec: 4.5 },
  { id: 'ielts_s4_03', section: 'Section 4', topic: 'Conservation', transcript: 'Deforestation remains a primary cause of habitat loss.', durationSec: 4.5 },
  { id: 'ielts_s4_04', section: 'Section 4', topic: 'Marine Biology', transcript: 'Marine mammals rely heavily on sound to navigate.', durationSec: 4.5 },
  { id: 'ielts_s4_05', section: 'Section 4', topic: 'Clean Energy', transcript: 'Solar power offers a sustainable alternative to coal.', durationSec: 4.5 },
  { id: 'ielts_s4_06', section: 'Section 4', topic: 'Psychology', transcript: 'Regular sleep strongly improves long-term memory recall.', durationSec: 4.5 },
  { id: 'ielts_s4_07', section: 'Section 4', topic: 'Agriculture', transcript: 'Crop rotation helps restore essential nutrients in soil.', durationSec: 4.5 },
  { id: 'ielts_s4_08', section: 'Section 4', topic: 'Architecture', transcript: 'Natural sunlight reduces electricity use in modern buildings.', durationSec: 4.5 },
  { id: 'ielts_s4_09', section: 'Section 4', topic: 'Economics', transcript: 'Rising transport costs directly affect global food prices.', durationSec: 4.5 },
  { id: 'ielts_s4_10', section: 'Section 4', topic: 'Technology', transcript: 'Automated sensors measure air quality every single hour.', durationSec: 4.5 },
  { id: 'ielts_s4_11', section: 'Section 4', topic: 'Public Health', transcript: 'Clean drinking water significantly lowers infection rates.', durationSec: 4.5 },
  { id: 'ielts_s4_12', section: 'Section 4', topic: 'Geology', transcript: 'Volcanic ash creates extremely fertile farmland over time.', durationSec: 4.5 },
  { id: 'ielts_s4_13', section: 'Section 4', topic: 'Migration', transcript: 'Migrating birds follow seasonal changes across continents.', durationSec: 4.5 },
  { id: 'ielts_s4_14', section: 'Section 4', topic: 'Ocean Currents', transcript: 'Warm ocean currents influence coastal temperatures year-round.', durationSec: 4.5 },
  { id: 'ielts_s4_15', section: 'Section 4', topic: 'History', transcript: 'Ancient trade routes connected distant cities and cultures.', durationSec: 4.5 },
  { id: 'ielts_s4_16', section: 'Section 4', topic: 'Innovation', transcript: 'Lightweight materials transformed modern aircraft engine design.', durationSec: 4.5 },
  { id: 'ielts_s4_17', section: 'Section 4', topic: 'Ecosystems', transcript: 'Wetlands naturally filter pollutants from local river water.', durationSec: 4.5 },
  { id: 'ielts_s4_18', section: 'Section 4', topic: 'Education', transcript: 'Active listening builds confidence in academic seminar discussions.', durationSec: 4.5 },
];

export function ieltsItemsToMagicBallCards(items: CambridgeIeltsItem[]): MagicBallCard[] {
  return items.map((item) => ({
    id: item.id,
    word: item.transcript,
    media: '🎧',
    clueText: `${item.section} · ${item.topic}`,
    questionText: `Listen and type what you hear (${item.section})`,
    speakText: item.transcript,
    audioTranscript: item.transcript,
    audioDurationSec: Math.min(5, Math.max(3, item.durationSec || 4.5)),
    ieltsSection: item.section,
    ieltsTopic: item.topic,
    isListeningCard: true,
    isQuestionCard: false,
  }));
}

export const IELTS_SECTION_TABS: Array<{ id: IeltsSectionId; label: string; badge: string }> = [
  { id: 'all', label: 'All Sections', badge: `${CAMBRIDGE_IELTS_LISTENING_ITEMS.length}` },
  {
    id: 'Section 1',
    label: 'Section 1',
    badge: `${CAMBRIDGE_IELTS_LISTENING_ITEMS.filter((i) => i.section === 'Section 1').length}`,
  },
  {
    id: 'Section 2',
    label: 'Section 2',
    badge: `${CAMBRIDGE_IELTS_LISTENING_ITEMS.filter((i) => i.section === 'Section 2').length}`,
  },
  {
    id: 'Section 3',
    label: 'Section 3',
    badge: `${CAMBRIDGE_IELTS_LISTENING_ITEMS.filter((i) => i.section === 'Section 3').length}`,
  },
  {
    id: 'Section 4',
    label: 'Section 4',
    badge: `${CAMBRIDGE_IELTS_LISTENING_ITEMS.filter((i) => i.section === 'Section 4').length}`,
  },
];

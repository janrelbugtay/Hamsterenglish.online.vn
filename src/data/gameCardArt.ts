import hamsterMascotFallbackImg from "../assets/images/hamster_mascot_fullbody_1795367067754.jpg";

// Existing Vite-bundled covers
import hamscanCardImg from "../assets/images/hamscan_classroom_banner_1796363160201.jpg";
import treasureGoCardImg from "../assets/images/treasure_go_card_1797924330794.jpg";
import noiseControlCardImg from "../assets/images/noise_control_card_1795022921714.jpg";
import hamsterCombatCardImg from "../assets/images/hamster_combat_card_1796549898053.jpg";

// Card covers & brand logo served directly from /public/images/
const hamsterBrandLogoImg = "/images/hamster-logo-transparent.png";
const mosquitoSlapCardImg = "/images/mosquito-slap-card.jpg";
const bubblePopCardImg = "/images/bubble-pop-card.jpg";
const rollerCoasterQuizCardImg = "/images/roller-coaster-quiz-card.jpg";
const yogaQuizCardImg = "/images/yoga-quiz-card.jpg";
const pushWarsCardImg = "/images/push-wars-card.jpg";
const mysteryBoxCardImg = "/images/mystery-box-card.jpg";
const neonChainCardImg = "/images/neon-chain-card.jpg";
const bubbleIslandCardImg = "/images/bubble-island-card.jpg";
const sharkAttackCardImg = "/images/shark-attack-card.jpg";
const familyFeudCardImg = "/images/family-feud-card.jpg";
const hamsterPaintballCardImg = "/images/hamster-paintball-card.jpg";
const ticTacToeCardImg = "/images/tic-tac-toe-card.jpg";
const namePickerCardImg = "/images/name-picker-card-v3.png";
const flashcardsCardImg = "/images/flashcards-card-v3.jpg";
const videoQuizCardImg = "/images/video-quiz-card-v3.jpg";
const phonemicMasterCardImg = "/images/phonemic-master-card-v3.jpg";

export {
  hamsterBrandLogoImg,
  hamsterMascotFallbackImg,
  hamscanCardImg,
  treasureGoCardImg,
  noiseControlCardImg,
  hamsterCombatCardImg,
  mosquitoSlapCardImg,
  bubblePopCardImg,
  rollerCoasterQuizCardImg,
  yogaQuizCardImg,
  pushWarsCardImg,
  mysteryBoxCardImg,
  neonChainCardImg,
  bubbleIslandCardImg,
  sharkAttackCardImg,
  familyFeudCardImg,
  hamsterPaintballCardImg,
  ticTacToeCardImg,
  namePickerCardImg,
  flashcardsCardImg,
  videoQuizCardImg,
  phonemicMasterCardImg,
};

export const GAME_CARD_IMAGE_BY_ID: Record<string, string> = {
  hamscan: hamscanCardImg,
  "treasure-go": treasureGoCardImg,
  treasurego: treasureGoCardImg,
  "squid-game-picker": namePickerCardImg,
  "flashcards-match": flashcardsCardImg,
  "hamster-pop-quiz": videoQuizCardImg,
  "phonemic-master": phonemicMasterCardImg,
  "sleeping-hamster": noiseControlCardImg,
  "slap-and-chop": mosquitoSlapCardImg,
  "bubble-pop": bubblePopCardImg,
  "roller-coaster-quiz": rollerCoasterQuizCardImg,
  "yoga-quiz": yogaQuizCardImg,
  sumo: hamsterCombatCardImg,
  "sumo-tags": hamsterCombatCardImg,
  "hamster-combat": hamsterCombatCardImg,
  "push-wars": pushWarsCardImg,
  pushwars: pushWarsCardImg,
  "mystery-box": mysteryBoxCardImg,
  "neon-chain": neonChainCardImg,
  "bubble-sentence-pro": bubbleIslandCardImg,
  "bubble-island": bubbleIslandCardImg,
  "shark-attack": sharkAttackCardImg,
  "family-feud": familyFeudCardImg,
  "hamster-paintball": hamsterPaintballCardImg,
  "tic-tac-toe": ticTacToeCardImg,
};

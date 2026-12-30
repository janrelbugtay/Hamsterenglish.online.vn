import hamsterBrandLogoImg from "../assets/images/cards/teacherjan-mascot-transparent.png";
const hamsterMascotFallbackImg = "/assets/aistudio/image_64f131cf.png";

// Existing Vite-bundled covers
import hamscanCardImg from "../assets/images/hamscan_classroom_banner_1796363160201.jpg";
import treasureGoCardImg from "../assets/images/treasure_go_card_1797924330794.jpg";
import noiseControlCardImg from "../assets/images/noise_control_card_1795022921714.jpg";
import hamsterCombatCardImg from "../assets/images/hamster_combat_card_1796549898053.jpg";
import magicBallCardImg from "../assets/images/flashcard_magic_ball_1798021015446.jpg";

// All game card covers bundled directly by Vite so they load reliably in dev & production
import mosquitoSlapCardImg from "../assets/images/cards/mosquito-slap-card.jpg";
import bubblePopCardImg from "../assets/images/cards/bubble-pop-card.jpg";
import rollerCoasterQuizCardImg from "../assets/images/cards/roller-coaster-quiz-card.jpg";
import yogaQuizCardImg from "../assets/images/cards/yoga-quiz-card.jpg";
import pushWarsCardImg from "../assets/images/cards/push-wars-card.jpg";
import phaoDatCardImg from "../assets/images/phao_dat_card_1798556941097.jpg";
import nemConCardImg from "../assets/images/nem_con_card_cover_1798563762788.jpg";
import familyHouseCardImg from "../assets/images/family_house_card_1798630631445.jpg";
import mysteryBoxCardImg from "../assets/images/cards/mystery-box-card.jpg";
import neonChainCardImg from "../assets/images/word_chain_card_1798437957405.jpg";
import bubbleIslandCardImg from "../assets/images/cards/bubble-island-card.jpg";
import sharkAttackCardImg from "../assets/images/cards/shark-attack-card.jpg";
import familyFeudCardImg from "../assets/images/cards/family-feud-card.jpg";
import hamsterPaintballCardImg from "../assets/images/cards/hamster-paintball-card.jpg";
import ticTacToeCardImg from "../assets/images/cards/tic-tac-toe-card.jpg";
import namePickerCardImg from "../assets/images/cards/name-picker-card-v3.png";
import flashcardsCardImg from "../assets/images/cards/flashcards-card-v3.jpg";
import videoQuizCardImg from "../assets/images/cards/video-quiz-card-v3.jpg";
import phonemicMasterCardImg from "../assets/images/cards/phonemic-master-card-v3.jpg";
import listenUpCardImg from "../assets/images/cards/listen-up-card.jpg";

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
  phaoDatCardImg,
  nemConCardImg,
  familyHouseCardImg,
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
  magicBallCardImg,
  listenUpCardImg,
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
  "phao-dat": phaoDatCardImg,
  phaodat: phaoDatCardImg,
  "nem-con": nemConCardImg,
  nemcon: nemConCardImg,
  "family-house": familyHouseCardImg,
  familyhouse: familyHouseCardImg,
  "mystery-box": mysteryBoxCardImg,
  "neon-chain": neonChainCardImg,
  "bubble-sentence-pro": bubbleIslandCardImg,
  "bubble-island": bubbleIslandCardImg,
  "shark-attack": sharkAttackCardImg,
  "family-feud": familyFeudCardImg,
  "hamster-paintball": hamsterPaintballCardImg,
  "tic-tac-toe": ticTacToeCardImg,
  "magic-ball": magicBallCardImg,
  magicball: magicBallCardImg,
  "listen-up": listenUpCardImg,
  listenup: listenUpCardImg,
};

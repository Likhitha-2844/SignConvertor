/**
 * Lightweight, real English word dictionary & suggestion engine for SignConnect
 * Alphabet Recognition mode.
 *
 * Rules:
 * - Never silently replaces what the user signed.
 * - Suggests exact word verification & completions while spelling.
 * - Supports fuzzy single-edit suggestions (e.g. HELO -> HELLO) for user confirmation.
 */

const COMMON_WORDS = [
  "A", "ABLE", "ABOUT", "ABOVE", "ACCEPT", "ACROSS", "ACT", "ADDRESS", "AFRAID", "AFTER",
  "AFTERNOON", "AGAIN", "AGE", "AGREE", "AIR", "ALL", "ALLOW", "ALMOST", "ALONE", "ALONG",
  "ALWAYS", "AM", "AMAZING", "AMONG", "AN", "AND", "ANGRY", "ANIMAL", "ANSWER", "ANY",
  "ANYONE", "ANYTHING", "APPLE", "ARE", "AREA", "ARM", "AROUND", "ARRIVE", "ASK", "AT",
  "AUNT", "AWAY", "BABY", "BACK", "BAD", "BAG", "BALL", "BANANA", "BANK", "BATH",
  "BE", "BEAUTIFUL", "BECAUSE", "BED", "BEFORE", "BEGIN", "BEHIND", "BELIEVE", "BEST", "BETTER",
  "BETWEEN", "BIG", "BIRD", "BIRTHDAY", "BLACK", "BLUE", "BOAT", "BODY", "BOOK", "BORN",
  "BOTH", "BOX", "BOY", "BREAD", "BREAK", "BREAKFAST", "BRING", "BROTHER", "BROWN", "BUS",
  "BUSY", "BUT", "BUY", "BY", "CALL", "CALM", "CAMERA", "CAN", "CAR", "CARE",
  "CAREFUL", "CARRY", "CAT", "CATCH", "CENTER", "CHAIR", "CHANGE", "CHAT", "CHECK", "CHILD",
  "CHILDREN", "CITY", "CLASS", "CLASSROOM", "CLEAN", "CLEAR", "CLOCK", "CLOSE", "CLOTHES", "CLOUD",
  "COFFEE", "COLD", "COLLEGE", "COLOR", "COME", "COMMUNICATE", "COMPANY", "COMPUTER", "CONNECT", "COOK",
  "COOL", "CORRECT", "COST", "COULD", "COUNTRY", "COURSE", "COUSIN", "CUP", "CUT", "DANCE",
  "DARK", "DATE", "DAUGHTER", "DAY", "DEAF", "DEAR", "DEEP", "DEGREE", "DELICIOUS", "DESK",
  "DIFFERENT", "DIFFICULT", "DINNER", "DIRTY", "DO", "DOCTOR", "DOG", "DOOR", "DOWN", "DREAM",
  "DRESS", "DRINK", "DRIVE", "DRY", "EACH", "EAR", "EARLY", "EARTH", "EASY", "EAT",
  "EDUCATION", "EGG", "EIGHT", "EMAIL", "EMERGENCY", "END", "ENGINEER", "ENGINEERING", "ENGLISH", "ENJOY",
  "ENOUGH", "ENTER", "EVENING", "EVERY", "EVERYBODY", "EVERYONE", "EVERYTHING", "EXAM", "EXAMPLE", "EXCITED",
  "EXCUSE", "EXPLAIN", "EYE", "FACE", "FACT", "FALL", "FAMILY", "FAR", "FAST", "FATHER",
  "FAVORITE", "FEEL", "FEW", "FIND", "FINE", "FINGER", "FINISH", "FIRE", "FIRST", "FISH",
  "FIVE", "FLOOR", "FLOWER", "FLY", "FOLLOW", "FOOD", "FOOT", "FOR", "FORGET", "FOUR",
  "FREE", "FRIDAY", "FRIEND", "FROM", "FRONT", "FRUIT", "FULL", "FUN", "FUTURE", "GAME",
  "GARDEN", "GIRL", "GIVE", "GLAD", "GLASS", "GO", "GOD", "GOLD", "GOOD", "GOODBYE",
  "GRANDFATHER", "GRANDMOTHER", "GREAT", "GREEN", "GROUND", "GROUP", "GROW", "GUESS", "GUIDE", "HAIR",
  "HALF", "HAND", "HAPPY", "HARD", "HAT", "HAVE", "HE", "HEAD", "HEALTH", "HEAR",
  "HEART", "HEAT", "HEAVY", "HELLO", "HELP", "HER", "HERE", "HI", "HIGH", "HINDI",
  "HOLD", "HOLIDAY", "HOME", "HOMEWORK", "HOPE", "HOSPITAL", "HOT", "HOTEL", "HOUR", "HOUSE",
  "HOW", "HUNDRED", "HUNGRY", "HURRY", "HURT", "I", "ICE", "IDEA", "IF", "IMPORTANT",
  "IN", "INDIA", "INDIAN", "INSIDE", "INTERESTING", "INTO", "INVITE", "IS", "IT", "JOB",
  "JOIN", "JUICE", "JUMP", "JUST", "KANNADA", "KEEP", "KEY", "KID", "KIND", "KITCHEN",
  "KNEE", "KNOW", "LAB", "LANGUAGE", "LARGE", "LAST", "LATE", "LAUGH", "LEARN", "LEAVE",
  "LEFT", "LEG", "LESSON", "LET", "LETTER", "LIBRARY", "LIFE", "LIGHT", "LIKE", "LINE",
  "LISTEN", "LITTLE", "LIVE", "LONG", "LOOK", "LOST", "LOUD", "LOVE", "LOW", "LUNCH",
  "MACHINE", "MAKE", "MAN", "MANY", "MARKET", "MAY", "MAYBE", "ME", "MEAN", "MEDICINE",
  "MEET", "MEETING", "MESSAGE", "MILK", "MIND", "MINUTE", "MISS", "MOBILE", "MOM", "MONDAY",
  "MONEY", "MONTH", "MOON", "MORE", "MORNING", "MOST", "MOTHER", "MOUTH", "MOVE", "MOVIE",
  "MUCH", "MUSIC", "MUST", "MY", "NAME", "NEAR", "NEED", "NEVER", "NEW", "NEXT",
  "NICE", "NIGHT", "NINE", "NO", "NOISE", "NOON", "NORTH", "NOSE", "NOT", "NOTE",
  "NOTHING", "NOW", "NUMBER", "NURSE", "OF", "OFF", "OFFICE", "OFTEN", "OH", "OK",
  "OKAY", "OLD", "ON", "ONCE", "ONE", "ONLY", "OPEN", "OR", "ORANGE", "OTHER",
  "OUR", "OUT", "OUTSIDE", "OVER", "OWN", "PAGE", "PAIN", "PAPER", "PARENT", "PARENTS",
  "PARK", "PART", "PARTY", "PASS", "PAST", "PAY", "PEN", "PENCIL", "PEOPLE", "PERSON",
  "PHONE", "PHOTO", "PICTURE", "PLACE", "PLAN", "PLAY", "PLEASE", "POCKET", "POINT", "POLICE",
  "POOR", "POSSIBLE", "POTATO", "POWER", "PRACTICE", "PRAY", "PRETTY", "PRICE", "PROBLEM", "PROJECT",
  "PROUD", "PULL", "PUSH", "PUT", "QUESTION", "QUICK", "QUIET", "RAIN", "READ", "READY",
  "REAL", "REALLY", "REASON", "RED", "REMEMBER", "REPEAT", "REST", "RETURN", "RICE", "RICH",
  "RIDE", "RIGHT", "RING", "RIVER", "ROAD", "ROOM", "ROUND", "RUN", "SAD", "SAFE",
  "SALT", "SAME", "SATURDAY", "SAVE", "SAY", "SCHOOL", "SCIENCE", "SEA", "SEAT", "SECOND",
  "SEE", "SELL", "SEND", "SENTENCE", "SEVEN", "SHARE", "SHE", "SHIRT", "SHOE", "SHOP",
  "SHORT", "SHOULD", "SHOW", "SICK", "SIDE", "SIGN", "SIGNATURE", "SIMPLE", "SING", "SISTER",
  "SIT", "SIX", "SIZE", "SKY", "SLEEP", "SLOW", "SMALL", "SMILE", "SNOW", "SO",
  "SOAP", "SOFT", "SOME", "SOMEONE", "SOMETHING", "SON", "SONG", "SOON", "SORRY", "SOUND",
  "SOUTH", "SPACE", "SPEAK", "SPECIAL", "SPEECH", "SPEED", "SPELL", "SPEND", "SPORT", "SPRING",
  "STAND", "STAR", "START", "STATION", "STAY", "STEP", "STILL", "STOP", "STORE", "STORY",
  "STREET", "STRONG", "STUDENT", "STUDY", "SUBJECT", "SUCCESS", "SUGAR", "SUMMER", "SUN", "SUNDAY",
  "SURE", "SWEET", "SWIM", "SYSTEM", "TABLE", "TAKE", "TALK", "TALL", "TAMIL", "TEA",
  "TEACH", "TEACHER", "TEAM", "TELL", "TELUGU", "TEN", "TEST", "TEXT", "THANK", "THANKS",
  "THAT", "THE", "THEIR", "THEM", "THEN", "THERE", "THESE", "THEY", "THING", "THINK",
  "THIRD", "THIS", "THOSE", "THREE", "THROUGH", "THURSDAY", "TICKET", "TIME", "TIRED", "TO",
  "TODAY", "TOGETHER", "TOMORROW", "TONIGHT", "TOO", "TOP", "TOUCH", "TOWN", "TRAIN", "TRANSLATE",
  "TRAVEL", "TREE", "TRUE", "TRY", "TUESDAY", "TURN", "TWO", "UNCLE", "UNDER", "UNDERSTAND",
  "UNIVERSITY", "UNTIL", "UP", "US", "USE", "USEFUL", "USUALLY", "VERY", "VIDEO", "VILLAGE",
  "VISIT", "VOICE", "WAIT", "WAKE", "WALK", "WALL", "WANT", "WARM", "WASH", "WATCH",
  "WATER", "WAY", "WE", "WEAR", "WEATHER", "WEDNESDAY", "WEEK", "WEEKEND", "WELCOME", "WELL",
  "WEST", "WHAT", "WHEN", "WHERE", "WHICH", "WHILE", "WHITE", "WHO", "WHOLE", "WHY",
  "WIFE", "WILL", "WIN", "WIND", "WINDOW", "WINTER", "WISH", "WITH", "WITHOUT", "WOMAN",
  "WOMEN", "WONDERFUL", "WORD", "WORK", "WORLD", "WORRY", "WRITE", "WRONG", "YEAR", "YELLOW",
  "YES", "YESTERDAY", "YET", "YOU", "YOUNG", "YOUR", "YOURSELF", "ZERO",
];

const WORD_SET = new Set(COMMON_WORDS);

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

export function isValidWord(word) {
  const clean = (word || "").trim().toUpperCase();
  return clean.length > 0 && WORD_SET.has(clean);
}

/**
 * Returns { exactMatch: boolean, completions: string[], corrections: string[] }
 */
export function getWordSuggestions(prefix) {
  const clean = (prefix || "").trim().toUpperCase().replace(/[^A-Z]/g, "");
  if (!clean) {
    return { exactMatch: false, completions: [], corrections: [] };
  }

  const exactMatch = WORD_SET.has(clean);
  const completions = COMMON_WORDS.filter((w) => w.startsWith(clean) && w !== clean)
    .sort((a, b) => a.length - b.length || a.localeCompare(b))
    .slice(0, 6);

  let corrections = [];
  if (!exactMatch && clean.length >= 2) {
    corrections = COMMON_WORDS.map((w) => ({ w, d: editDistance(clean, w) }))
      .filter((x) => x.d <= (clean.length <= 4 ? 1 : 2))
      .sort((a, b) => a.d - b.d || Math.abs(a.w.length - clean.length) - Math.abs(b.w.length - clean.length))
      .map((x) => x.w)
      .slice(0, 5);
  }

  return { exactMatch, completions, corrections };
}

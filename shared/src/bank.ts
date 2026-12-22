import type { CategoryChoice, CategoryId, ContentItem, GameId } from './types.ts';
import { ADULT_CATEGORIES, CATEGORIES, type Lang } from './types.ts';
import { DRAW_TH, LIAR_TH, MOST_LIKELY_TH, TIER_LIST_TH, WHO_SAID_TH, WYR_TH } from './bank.th.ts';

type Bank = Record<CategoryId, string[]>;

/** "Who is most likely to …?" endings. */
const MOST_LIKELY: Bank = {
  funny: [
    'accidentally become a criminal without realizing it',
    'laugh at the worst possible moment',
    'trip over absolutely nothing',
    'get lost in their own neighborhood',
    'talk their way out of a parking ticket',
    'start a dance battle at a wedding',
    'fall asleep at their own party',
    'send a voice message that lasts 12 minutes',
    'get into an argument with a vending machine',
    'name their pet something ridiculous',
    'become a meme without trying',
    'order the weirdest thing on the menu',
    'wave back at someone who was waving at someone else',
    'still be laughing at a joke from three days ago',
  ],
  friendship: [
    'remember everyone’s birthday',
    'show up with snacks nobody asked for (but everyone needed)',
    'drop everything to help a friend move',
    'organize the group trip and do all the planning',
    'keep a secret forever',
    'be the first to text "home safe?"',
    'hype you up before a big day',
    'forgive you before you even apologize',
    'still be friends with everyone here in 30 years',
    'give the most thoughtful gift',
    'go along with any plan, no questions asked',
    'turn a quick coffee into a five-hour hangout',
  ],
  embarrassing: [
    'like an ex’s photo from 2016 at 3am',
    'send a text to the wrong group chat',
    'sing loudly with their headphones in, thinking nobody can hear',
    'wave at a stranger thinking it’s a friend',
    'get caught talking to themselves',
    'cry during a kids’ movie',
    'forget someone’s name mid-conversation',
    'walk into a glass door',
    'have a secret cringe phase they hope nobody finds',
    'still use the password "password123"',
    'reply-all to a company email by mistake',
    'get stuck somewhere really stupid',
  ],
  hypothetical: [
    'win the lottery and lose it all in a year',
    'befriend an alien before the government does',
    'become president of a small country by accident',
    'survive a week without their phone',
    'accidentally start a cult',
    'get stuck in a time loop and not notice',
    'be chosen for a secret mission',
    'become famous for something completely random',
    'open a restaurant that somehow works',
    'adopt 20 cats overnight',
    'win a reality TV show',
    'move to another country on a whim',
  ],
  survival: [
    'survive the longest in a zombie apocalypse',
    'be the first one eaten in a horror movie',
    'build a shelter from sticks and actually make it work',
    'eat something they really shouldn’t in the wild',
    'trust the obviously evil character',
    'lead the group to safety',
    'panic and make everything worse',
    'befriend a wild animal',
    'survive a month on a deserted island',
    'stockpile snacks for the end of the world',
    'go investigate the weird noise in the basement',
    'barter their way out of any disaster',
  ],
  personality: [
    'overthink a two-word text',
    'be a morning person on purpose',
    'have a 5-year plan in a spreadsheet',
    'cancel plans to stay home and enjoy it',
    'cry at a commercial',
    'start a deep conversation at 2am',
    'win an argument with zero facts',
    'have 200 open browser tabs',
    'be the calmest person in a crisis',
    'take a personality test and make it their whole personality',
    'get competitive over a board game',
    'make friends with the Uber driver',
  ],
  relationship: [
    'fall in love on vacation',
    'get married first',
    'plan an over-the-top proposal',
    'still be texting their crush in five years without making a move',
    'forget an anniversary',
    'stay friends with all their exes',
    'have the most dramatic breakup story',
    'go on a date with someone they met in line',
    'write a love letter by hand',
    'be married to their best friend',
    'say "I love you" first',
    'fall for someone because of their dog',
  ],
  controversial: [
    'put pineapple on everything',
    'defend a movie everyone else hates',
    'argue that a hot dog is a sandwich',
    'refuse to ever say sorry first',
    'skip the gym and still claim they work out',
    'think they could beat a professional at their own sport',
    'judge you by your music taste',
    'start drama in the group chat',
    'say what everyone is thinking (out loud)',
    'eat cereal with water',
    'recline their plane seat all the way',
    'keep a grudge for 10 years',
  ],
  dark: [
    'plan their own funeral playlist',
    'fake their death to get out of a party',
    'be the villain in someone else’s story',
    'get away with a crime because nobody would suspect them',
    'already know where they would hide a body (hypothetically)',
    'haunt their friends as a ghost',
    'sell their soul for a decent wifi connection',
    'have a secret double life',
    'get cancelled for one old tweet',
    'write a brutally honest will',
    'laugh at a funeral',
    'join a heist without asking any questions',
  ],
  chaos: [
    'eat a spoon of mustard for €5',
    'start a band with strangers tonight',
    'show up to a black-tie event in pajamas',
    'take a selfie with a celebrity uninvited',
    'buy something completely useless at 3am',
    'join a protest without knowing what it is about',
    'say yes to every suggestion for a whole day',
    'end up on the news by accident',
    'try to pet a goose',
    'lick a battery to check if it works',
    'turn a quiet night in into a road trip',
    'convince a stranger they are a long-lost cousin',
  ],
  spicy: [
    'hook up with someone at this party',
    'have a secret OnlyFans',
    'go back to their ex after one drink',
    'send a spicy text to the wrong person',
    'have a friends-with-benefits situation right now',
    'join the mile-high club',
    'go skinny dipping tonight',
    'have the most embarrassing bedside drawer',
    'date two people at once without them knowing',
    'flirt their way out of a speeding ticket',
    'slide into a celebrity’s DMs',
    'kiss someone in this room before the night ends',
    'have a secret kink nobody would guess',
    'do the walk of shame in last night’s outfit',
    'get a sugar daddy or sugar mommy',
    'be the loudest neighbor at 2am (not because of music)',
  ],
  dark18: [
    'fake their own death for the insurance money',
    'get away with murder because they cried convincingly',
    'eat someone first after a plane crash',
    'outlive everyone here purely out of spite',
    'start a cult just for the tax benefits',
    'end up in a true-crime documentary',
    'have a burner phone on them right now',
    'write their ex into their will just to insult them',
    'sell a family member for a new console',
    'haunt their enemies for eternity',
    'survive a horror movie by sacrificing everyone else',
    'have a shovel and a bag of lime in their car',
    'plan their own funeral as a roast of everyone attending',
    'become a supervillain after one bad day',
  ],
};

const TIER_LIST: Bank = {
  funny: [
    'Who is the funniest without trying?',
    'Who has the worst sense of humor?',
    'Best at telling a story at a party',
    'Who would win a roast battle?',
    'Who laughs the loudest?',
    'Best meme sender in the group chat',
    'Who would be the best stand-up comedian?',
    'Who has the worst dance moves?',
    'Funniest drunk',
    'Best at impressions',
  ],
  friendship: [
    'Best friend to call at 3am',
    'Most reliable in a crisis',
    'Best at giving advice',
    'Most likely to show up on time',
    'Best gift giver',
    'Who you would want on a road trip',
    'Best at keeping secrets',
    'Most loyal friend',
    'Best hype person',
    'Best roommate',
  ],
  embarrassing: [
    'Who has the most embarrassing stories?',
    'Worst at flirting',
    'Most likely to fall over in public',
    'Cringiest teenage phase',
    'Worst karaoke singer',
    'Worst texting habits',
    'Who would be most embarrassed by their search history?',
    'Most awkward on video calls',
    'Worst cook',
    'Worst fashion choices (past or present)',
  ],
  hypothetical: [
    'Who would become a millionaire first?',
    'Best president of the world',
    'Who would survive longest in medieval times?',
    'Best person to swap lives with for a day',
    'Who would win a reality TV show?',
    'Best superhero (power of their choice)',
    'Who would be the best secret agent?',
    'Best person to lead a pirate ship',
    'Who would last longest without their phone?',
    'Best talk show host',
  ],
  survival: [
    'Who would survive longest in a zombie apocalypse?',
    'Who would survive longest on a deserted island?',
    'Best at reading a paper map',
    'Who would win a 1v1 against a goose?',
    'Most useful in a power outage',
    'Who you want on your team in the Hunger Games',
    'Who would survive a horror movie?',
    'Best at starting a fire without matches',
    'Who would last longest lost in the woods?',
    'Who would get everyone killed first?',
  ],
  personality: [
    'Smartest to dumbest',
    'Most chaotic to most chill',
    'Most organized',
    'Most stubborn',
    'Biggest overthinker',
    'Most competitive',
    'Best sense of style',
    'Most dramatic',
    'Most likely to be a secret genius',
    'Best at making decisions quickly',
  ],
  relationship: [
    'Best partner material',
    'Biggest flirt',
    'Most romantic',
    'Best wingman',
    'Most likely to have a celebrity crush they take seriously',
    'Worst first-date energy',
    'Best at relationship advice they don’t follow',
    'Most likely to marry rich',
    'Pickiest dater',
    'Best wedding speech giver',
  ],
  controversial: [
    'Best to worst music taste',
    'Who has the worst opinions about food?',
    'Most likely to be right in an argument',
    'Worst movie taste',
    'Most stubborn about their wrong opinion',
    'Best to worst driver',
    'Who has the most unpopular opinions?',
    'Worst at sharing food',
    'Most dramatic about minor inconveniences',
    'Who is secretly the most judgmental?',
  ],
  dark: [
    'Most likely to be a supervillain',
    'Who would betray the group first?',
    'Best at hiding the evidence',
    'Who would join a cult?',
    'Most likely to survive a murder mystery dinner',
    'Most likely to be the killer in a murder mystery',
    'Who would sell out the group for money?',
    'Scariest when angry',
    'Most suspicious if something went missing',
    'Who would rule the afterlife?',
  ],
  chaos: [
    'Most unhinged at 2am',
    'Most likely to say yes to a terrible idea',
    'Most chaotic driver',
    'Best at making a boring night fun',
    'Weirdest snack combinations',
    'Who would win in a pillow fight?',
    'Most likely to start a food fight',
    'Who would win a hot dog eating contest?',
    'Best at sneaking into a VIP area',
    'Most chaotic shopping cart',
  ],
  spicy: [
    'Best kisser (judging by vibes only)',
    'Most vanilla to most freaky',
    'Biggest flirt after two drinks',
    'Who would make the most money on OnlyFans?',
    'Hottest in this room (no ties allowed)',
    'Worst at sexting',
    'Most likely to have a wild secret past',
    'Best one-night stand energy',
    'Most likely to have a hickey right now',
    'Best at dirty talk (pure guesswork)',
    'Most walk-of-shame energy',
    'Best wingman to worst cockblock',
  ],
  dark18: [
    'Who would last longest in prison?',
    'Most likely to be a serial killer',
    'Best at disposing of evidence',
    'Who would you eat first in a plane crash?',
    'Most likely to have a secret second family',
    'Who would sell their soul fastest?',
    'Best cult leader',
    'Who would betray the group for €1000?',
    'Worst person to share a bunker with',
    'Most likely to haunt you after death',
  ],
};

/** "a | b" */
const WYR: Bank = {
  funny: [
    'Sneeze glitter | Burp bubbles',
    'Always speak in rhymes | Always sing instead of talk',
    'Have a permanent clown nose | Have permanent clown shoes',
    'Laugh every time you’re sad | Cry every time you laugh',
    'Have a pet dinosaur the size of a cat | Have a cat the size of a dinosaur',
    'Narrate everything you do out loud | Have a laugh track follow you',
    'Wear socks with sandals forever | Wear a tuxedo everywhere',
    'Only whisper | Only shout',
    'Have spaghetti for hair | Sweat maple syrup',
    'Fight one horse-sized duck | Fight 100 duck-sized horses',
  ],
  friendship: [
    'Have one best friend forever | Have 20 good friends',
    'Your friends read your texts | Your friends see your search history',
    'Go on a trip with your friends with no money | Go alone with unlimited money',
    'Always be invited but always late | Never be invited but always on time',
    'Live next door to your best friend | Live with them',
    'Your friends plan your birthday | Plan everyone else’s birthdays',
    'Lose all your photos | Lose all your messages',
    'Be the funny friend | Be the wise friend',
    'Have a friend who always tells the truth | Have one who always makes you feel good',
    'Group chat goes silent forever | Group chat never stops buzzing',
  ],
  embarrassing: [
    'Have your playlist shown to everyone | Have your search history shown to everyone',
    'Trip on stage | Forget your speech on stage',
    'Accidentally like an old photo of your crush | Send them a text meant for someone else',
    'Have your teenage diary published | Have your old selfies posted',
    'Be caught singing in the car | Be caught talking to yourself',
    'Fart in an important meeting | Burp during a first date',
    'Have food in your teeth all day | Toilet paper stuck on your shoe all day',
    'Call your teacher "mom" | Call your date by your ex’s name',
    'Your parents join your group chat | Your boss follows your personal account',
    'Wear your outfit from 10 years ago | Wear your parents’ outfit from 30 years ago',
  ],
  hypothetical: [
    'Be able to fly | Be invisible',
    'Read minds | See the future',
    'Live in the past | Live in the future',
    'Pause time | Rewind time',
    'Speak every language | Talk to animals',
    'Be famous | Be rich',
    'Never need sleep | Never need food',
    'Live on the beach | Live in the mountains',
    'Teleport anywhere | Be able to stop aging',
    'Know when you will die | Know how you will die',
  ],
  survival: [
    'Be stranded on an island alone | Be stranded with someone you hate',
    'Fight a bear | Fight a shark',
    'Only eat canned food for a year | Only eat what you hunt',
    'Survive in the desert | Survive in the arctic',
    'Have a lighter | Have a knife',
    'Lose your sense of direction | Lose your sense of smell',
    'Zombie apocalypse with your family | With your friends',
    'Hide in a mall | Hide in a supermarket',
    'Be lost in space | Be lost at sea',
    'Have no internet for a month | No hot water for a month',
  ],
  personality: [
    'Always be 10 minutes late | Always be 20 minutes early',
    'Be the smartest person in the room | The funniest',
    'Never be able to lie | Never be able to tell if someone is lying',
    'Have a rewind button for life | A pause button',
    'Plan everything | Improvise everything',
    'Win every argument | Always be right but never win',
    'Be feared | Be loved',
    'Be a morning person | Be a night owl',
    'Give up music | Give up movies',
    'Live without coffee | Live without dessert',
  ],
  relationship: [
    'Date someone super funny | Date someone super attractive',
    'Have a long-distance relationship | Never get a day apart',
    'Know your partner’s every thought | Have them know yours',
    'Marry for love and be poor | Marry for money and be bored',
    'Your ex at your wedding | Your boss at your wedding',
    'Go on a blind date | Have your friends pick your date',
    'A partner who cooks | A partner who cleans',
    'Huge wedding | Elope in secret',
    'Find love at 20 | Find love at 40 with no regrets',
    'Read your partner’s texts | Never know who they text',
  ],
  controversial: [
    'Pineapple on pizza forever | Never eat pizza again',
    'Cats | Dogs',
    'Only watch remakes | Only watch sequels',
    'Give up cheese | Give up chocolate',
    'Always too hot | Always too cold',
    'Socks in bed | Never wear socks again',
    'Cereal before milk | Milk before cereal (and it’s legal now)',
    'Only text | Only call',
    'Lose all your money | Lose all your memories',
    'Be right but unpopular | Wrong but loved',
  ],
  dark: [
    'Know the date of your death | Know the cause of your death',
    'Be haunted by a friendly ghost | Live with a grumpy vampire',
    'Get away with one crime | Have one wish granted (no crimes)',
    'Be a famous villain | Be a forgotten hero',
    'Have your thoughts broadcast for 1 hour | Have your last 100 texts read out at your funeral',
    'Live forever alone | Die tomorrow surrounded by friends',
    'Be buried with your phone | Have your phone destroyed when you die',
    'Be the last human on Earth | Be the first human on Mars',
    'Have a ghost write your eulogy | Write your own',
    'Spend a night in a haunted house | A week in a prison',
  ],
  chaos: [
    'Have every song be the Macarena | Every meal be soup',
    'Replace your hands with crab claws | Your feet with wheels',
    'Swim in a pool of jelly | A pool of pudding',
    'Only be able to walk backwards | Only crawl',
    'Have a pet T-rex | A pet dragon that sneezes fire',
    'Your voice is Morgan Freeman’s | Your laugh is a goose honk',
    'Always smell like garlic | Always smell like wet dog',
    'Live in a treehouse | Live on a boat',
    'Have a rap battle with your boss | A dance-off with your grandma',
    'Every door is a slide | Every staircase is a trampoline',
  ],
  spicy: [
    'Have your texts with your crush read aloud | Have your browser history read aloud',
    'Kiss your ex | Kiss your boss',
    'Give up sex for a year | Give up your phone for a year',
    'Hook up with a stranger | Hook up with your best friend',
    'A partner who is a terrible kisser | A partner who is terrible in bed',
    'Accidentally sext your mom | Accidentally sext your boss',
    'Walk in on your parents | Have your parents walk in on you',
    'An amazing one-night stand | A long, boring relationship',
    'Skinny dip with your coworkers | Play strip poker with your in-laws',
    'Your nudes leak | Your diary leaks',
    'Only morning sex forever | Only midnight sex forever',
    'Date someone 20 years older | Date someone who still lives with their mom',
  ],
  dark18: [
    'Know when everyone you love will die | Know how they will die',
    'Eat a human to survive | Die with dignity',
    'Attend your own funeral | Read your own autopsy report',
    'A serial killer roommate who likes you | A ghost roommate who hates you',
    'Live forever while everyone dies | Die tomorrow',
    'Be a famous murderer | Be a forgotten saint',
    'Have your ashes turned into a vinyl | Have your ashes turned into fireworks',
    'Haunt your enemies | Protect your friends forever',
    'Be buried alive | Be lost at sea alone',
    'Get away with one murder | Get one wish (no murders)',
  ],
};

/** "truth question || liar's different question" — answers should sound similar. */
const LIAR: Bank = {
  funny: [
    'Describe the weirdest food you have ever eaten || Describe the best food you have ever eaten',
    'What would you name a pet goldfish? || What would you name a pet dragon?',
    'What is the funniest thing that happened to you at school? || What is the funniest thing that happened to you at work?',
    'Describe your dream sandwich || Describe your dream pizza',
    'What would your wrestling name be? || What would your rapper name be?',
    'What is the worst haircut you have had? || What is the worst outfit you have worn?',
    'What animal would you be and why? || What vegetable would you be and why?',
    'What is the most useless thing you own? || What is the most expensive thing you own?',
  ],
  friendship: [
    'How did you meet your best friend? || How did you meet your neighbor?',
    'What is the best gift a friend gave you? || What is the worst gift a friend gave you?',
    'Describe the perfect friends’ night out || Describe the perfect lazy Sunday',
    'What would you do if a friend borrowed money and forgot? || What would you do if a friend broke something of yours?',
    'Describe your best group trip || Describe your worst group trip',
    'What is the nicest thing a friend did for you? || What is the nicest thing a stranger did for you?',
    'Where would you take your friends on a dream holiday? || Where would you take your family on a dream holiday?',
    'What makes someone a good friend? || What makes someone a good boss?',
  ],
  embarrassing: [
    'Tell us about an embarrassing moment at school || Tell us about an embarrassing moment on holiday',
    'What was your most awkward date? || What was your most awkward job interview?',
    'What song do you secretly love? || What movie do you secretly love?',
    'When did you last fall in public? || When did you last get lost?',
    'What is your worst cooking disaster? || What is your worst DIY disaster?',
    'What was your cringiest phase? || What was your cringiest outfit?',
    'What is the dumbest way you have hurt yourself? || What is the dumbest thing you have broken?',
    'What did you lie about as a kid? || What did you get punished for as a kid?',
  ],
  hypothetical: [
    'What would you do with a million euros? || What would you do with ten euros?',
    'Which superpower would you choose? || Which superpower would you hate to have?',
    'If you could live anywhere, where? || If you had to leave home tomorrow, where would you go?',
    'Which famous person would you swap lives with? || Which famous person would you have dinner with?',
    'What would you do if you were invisible for a day? || What would you do if you could fly for a day?',
    'Which era would you time travel to? || Which era would you never visit?',
    'What would you put in a time capsule? || What would you save from a burning house?',
    'If you ran a restaurant, what would you serve? || If you ran a shop, what would you sell?',
  ],
  survival: [
    'What three items would you take to a desert island? || What three items would you take on a camping trip?',
    'How would you survive a zombie attack? || How would you survive a week in the wild?',
    'Where would you hide in a zombie apocalypse? || Where would you hide in a game of hide-and-seek?',
    'What food would you stockpile for the apocalypse? || What food would you bring to a picnic?',
    'Which animal would you hate to fight? || Which animal would you want as a sidekick?',
    'What skill would help you survive? || What skill do you wish you had learned?',
    'How long would you last alone in the forest? || How long could you last without your phone?',
    'Describe your survival bunker || Describe your dream house',
  ],
  personality: [
    'What is your morning routine? || What is your bedtime routine?',
    'What annoys you the most? || What makes you happiest?',
    'What is your biggest strength? || What is your biggest weakness?',
    'What would your autobiography be called? || What would your movie be called?',
    'Describe your perfect weekend || Describe your perfect birthday',
    'What job would you be terrible at? || What job would you be great at?',
    'What do you spend too much money on? || What do you refuse to spend money on?',
    'What is your hidden talent? || What is something you are bad at?',
  ],
  relationship: [
    'Describe your perfect first date || Describe your worst first date',
    'What is the biggest turn-off? || What is the biggest turn-on?',
    'What is the most romantic thing you have done? || What is the most romantic thing someone did for you?',
    'Describe your dream wedding || Describe your dream honeymoon',
    'What is a dating red flag? || What is a dating green flag?',
    'Who was your first celebrity crush? || Who is your current celebrity crush?',
    'What is the cheesiest pickup line you know? || What is the best compliment you have received?',
    'How do you know someone likes you? || How do you know someone is lying to you?',
  ],
  controversial: [
    'What food is overrated? || What food is underrated?',
    'Which popular movie do you dislike? || Which popular movie do you love?',
    'What is an unpopular opinion you hold? || What opinion do you share with most people?',
    'What trend should disappear? || What trend should come back?',
    'What is the worst pizza topping? || What is the best pizza topping?',
    'Which holiday is overrated? || Which holiday is the best?',
    'What should be illegal? || What should be legal?',
    'Which app should be deleted from the world? || Which app could you not live without?',
  ],
  dark: [
    'How would you get away with a bank heist? || How would you plan a surprise party?',
    'What song should play at your funeral? || What song should play at your wedding?',
    'What would your villain origin story be? || What would your superhero origin story be?',
    'What would you haunt people for as a ghost? || What would you do with one day left to live?',
    'Where would you hide something you stole? || Where would you hide your emergency money?',
    'What is the scariest thing that happened to you? || What is the weirdest thing that happened to you?',
    'What would you write on your gravestone? || What would you write in a fortune cookie?',
    'Who would you take to a secret underground lair? || Who would you take to a desert island?',
  ],
  chaos: [
    'What would you do if you woke up as a cat? || What would you do if you woke up as a toddler?',
    'Describe a new holiday you would invent || Describe a new sport you would invent',
    'What would you do with a pet T-rex? || What would you do with a pet penguin?',
    'What is the weirdest dream you have had? || What is the weirdest thing you have seen on the street?',
    'What would your theme park ride be? || What would your reality show be about?',
    'What would you yell from a rooftop? || What would you write in the sky with a plane?',
    'Describe the worst superhero || Describe the worst villain',
    'What would you do with 100 rubber ducks? || What would you do with 100 balloons?',
  ],
  spicy: [
    'Describe your ideal hookup spot || Describe your ideal picnic spot',
    'What is your most embarrassing bedroom moment? || What is your most embarrassing kitchen moment?',
    'Describe your worst kiss || Describe your worst handshake',
    'What is your biggest turn-on? || What is your favourite smell?',
    'Where is the riskiest place you would make out? || Where is the riskiest place you would fall asleep?',
    'Who is your celebrity hall pass? || Who is your dream celebrity dinner guest?',
    'What is your secret kink? || What is your secret hobby?',
    'Describe your wildest night out || Describe your calmest night in',
  ],
  dark18: [
    'How would you get rid of a body? || How would you get rid of an old couch?',
    'What would your last meal on death row be? || What would your birthday dinner be?',
    'Who here would you eat first to survive? || Who here would you share your last snack with?',
    'How would you fake your own death? || How would you fake a sick day?',
    'What is the worst thing you would do for €1 million? || What is the best thing you would do with €1 million?',
    'Describe your perfect revenge || Describe your perfect apology',
    'What would you do if you woke up next to a dead body? || What would you do if you woke up next to a stranger?',
    'What is on your secret burner phone? || What is on your work phone?',
  ],
};

const WHO_SAID: Bank = {
  funny: [
    'What is the worst thing to say at a wedding?',
    'Name a terrible name for a restaurant',
    'What would your pet say about you?',
    'Invent a new useless invention',
    'What is the worst superpower?',
    'What should never be said on a first date?',
    'Describe your dance style in 3 words',
    'Write a fortune cookie message',
    'What is a terrible slogan for a funeral home?',
    'What is the worst thing to hear from your pilot?',
  ],
  friendship: [
    'What is your favourite memory with this group?',
    'What is one thing this group should do together?',
    'Describe this group in a movie title',
    'What would this group’s band be called?',
    'What rule should this group have?',
    'What would be our group’s secret handshake?',
    'What is a compliment you would give the whole group?',
    'Where should our next trip be?',
  ],
  embarrassing: [
    'What is your most embarrassing nickname?',
    'What is a weird habit you have?',
    'What did you believe for way too long?',
    'What song would play when you walk into a room?',
    'What is your worst purchase ever?',
    'What is the last lie you told?',
    'What was your teenage dream job?',
    'What do you do when nobody is watching?',
  ],
  hypothetical: [
    'What would you do with a free day and unlimited money?',
    'If you were a villain, what would your evil plan be?',
    'If you started a cult, what would it worship?',
    'If animals could talk, which would be the rudest?',
    'What would your last meal be?',
    'If you could ban one thing, what would it be?',
    'What would you name your yacht?',
    'If you were a ghost, who would you haunt?',
  ],
  survival: [
    'What is your zombie apocalypse weapon?',
    'What is the first thing you would do in a blackout?',
    'Which celebrity would you want on your survival team?',
    'What would you trade your phone for on a desert island?',
    'What is your survival skill nobody knows about?',
    'What would you name your survival camp?',
  ],
  personality: [
    'What is your toxic trait?',
    'Describe yourself in three emojis (as words)',
    'What is your most controversial food opinion?',
    'What is something you are irrationally afraid of?',
    'What would your theme song be?',
    'What do you always overthink?',
    'What is your go-to karaoke song?',
    'What would be your specialist subject on a quiz show?',
  ],
  relationship: [
    'What is your biggest dating red flag?',
    'What is the worst pickup line?',
    'What would your dating profile headline be?',
    'What is the most unromantic gift?',
    'What is your perfect date in 5 words?',
    'What is the weirdest thing you find attractive?',
  ],
  controversial: [
    'What is your most unpopular opinion?',
    'What is the most overrated thing ever?',
    'What should be illegal but isn’t?',
    'Which celebrity is overrated?',
    'What is something everyone pretends to like?',
    'What is the worst pizza topping?',
  ],
  dark: [
    'What would your last words be?',
    'What would you do if you had one week left to live?',
    'What would you put on your gravestone?',
    'Who would you want to play you in your biopic?',
    'What is your most evil thought this week?',
    'What crime would you commit if it were legal for a day?',
  ],
  chaos: [
    'Make up a new word and its meaning',
    'What would you rename the moon?',
    'What is the strangest thing you would eat for €100?',
    'Describe a new sport',
    'What should the next national holiday be about?',
    'What would you do if you were a cat for a day?',
    'Invent a new ice cream flavour',
    'What is in your secret drawer?',
  ],
  spicy: [
    'Your most unhinged turn-on',
    'The worst thing you have done on a date',
    'Your celebrity hall pass and why',
    'The weirdest place you would hook up',
    'Your love life as a movie title',
    'The pettiest reason you ghosted someone',
    'Your best (or worst) sexting line',
    'Something you would only admit after midnight',
  ],
  dark18: [
    'Your most unhinged intrusive thought',
    'What would your serial killer nickname be?',
    'Who is in your will, and who gets nothing?',
    'The darkest joke you know (keep it short)',
    'What would you do if crime was legal for 24 hours?',
    'The dress code for your funeral',
    'Your plan if you accidentally killed someone',
    'Your last words, if they had to be a punchline',
  ],
};

const DRAW: Bank = {
  funny: ['A cat wearing a tuxedo', 'A dog driving a car', 'A banana in a hot tub', 'A grandma on a skateboard', 'A cow doing yoga', 'A shark at the dentist', 'A penguin on vacation', 'A snail in a race', 'A chicken crossing the road', 'A pizza with sunglasses'],
  friendship: ['Two friends sharing ice cream', 'A group selfie', 'A road trip', 'A secret handshake', 'A pillow fight', 'A surprise party', 'A campfire with friends', 'Best friends forever'],
  embarrassing: ['Tripping on stage', 'A bad haircut', 'Toilet paper on a shoe', 'Walking into a glass door', 'Spilling coffee on a laptop', 'Singing in the shower', 'A wardrobe malfunction', 'Sending a text to the wrong person'],
  hypothetical: ['A city on the moon', 'A flying car', 'A dragon as a pet', 'An underwater house', 'A robot chef', 'A time machine', 'A talking tree', 'A giant mushroom house'],
  survival: ['A zombie at the door', 'A shipwreck on an island', 'A bear in a tent', 'Building a raft', 'A treasure map', 'A volcano erupting', 'A snowstorm', 'A lost hiker'],
  personality: ['A night owl', 'A couch potato', 'A drama queen', 'A know-it-all', 'An early bird', 'A shopaholic', 'A party animal', 'A neat freak'],
  relationship: ['A first date', 'A wedding cake', 'A love letter', 'A broken heart', 'A candlelit dinner', 'Cupid missing his target', 'A proposal on one knee', 'Holding hands'],
  controversial: ['Pineapple pizza', 'A hot dog sandwich', 'Socks with sandals', 'Cereal with water', 'A cat vs a dog', 'A reclining plane seat'],
  dark: ['A haunted house', 'A ghost at a party', 'A vampire at the dentist', 'A grim reaper on holiday', 'A bank heist', 'A spooky graveyard', 'A skeleton playing the drums', 'A witch’s cauldron'],
  chaos: ['A goose stealing a phone', 'A cactus hugging a balloon', 'A toaster with legs', 'A wizard ordering fast food', 'A whale in a bathtub', 'A sloth at a disco', 'A dinosaur at a wedding', 'A llama in a spaceship'],
  spicy: ['A walk of shame', 'A hickey', 'Skinny dipping', 'A wild bachelor party', 'Strip poker', 'A 3am booty call', 'The mile-high club', 'An awkward morning after'],
  dark18: ['A murder mystery dinner', 'Death on vacation', 'A zombie eating brunch', 'Hiding a body in IKEA', 'A ghost at its own funeral', 'The grim reaper on a dating app', 'A cannibal’s cookbook', 'A haunted wedding'],
};

const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as CategoryId[];
const SAFE_IDS = CATEGORY_IDS.filter((c) => !ADULT_CATEGORIES.includes(c));

export const isAdultChoice = (c: CategoryChoice) => c === 'any18' || c === 'all' || ADULT_CATEGORIES.includes(c as CategoryId);

function categoriesFor(choice: CategoryChoice): CategoryId[] {
  if (choice === 'any') return SAFE_IDS;
  if (choice === 'any18') return [...ADULT_CATEGORIES];
  if (choice === 'all') return CATEGORY_IDS;
  return [choice];
}
/** Where to look when a category runs out, without crossing into 18+ content unasked. */
const fallbackFor = (choice: CategoryChoice) => (isAdultChoice(choice) ? categoriesFor(choice === 'all' ? 'all' : 'any18').concat(SAFE_IDS) : SAFE_IDS);

function rawFor(game: GameId, lang: Lang = 'en'): Bank {
  if (lang === 'th')
    return { mostlikely: MOST_LIKELY_TH, tierlist: TIER_LIST_TH, wyr: WYR_TH, liar: LIAR_TH, whosaid: WHO_SAID_TH, draw: DRAW_TH }[game];
  switch (game) {
    case 'mostlikely':
      return MOST_LIKELY;
    case 'tierlist':
      return TIER_LIST;
    case 'wyr':
      return WYR;
    case 'liar':
      return LIAR;
    case 'whosaid':
      return WHO_SAID;
    case 'draw':
      return DRAW;
  }
}

/** Title used for Would You Rather items. */
export const wyrTitle = (lang: Lang = 'en') => (lang === 'th' ? 'คุณจะเลือกแบบไหน…' : 'Would you rather…');

/** "steal a car" → "Who is most likely to steal a car?" (Thai: "ใครน่าจะ…มากที่สุด?"). */
export function mostLikelyText(text: string, lang: Lang = 'en'): string {
  let t = text.replace(/\s+/g, ' ').trim();
  if (!t) return t;
  // Phrase it in the language that was typed; the room language only decides when the text has no letters.
  const thai = /[\u0E00-\u0E7F]/.test(t) || (lang === 'th' && !/[a-z]/i.test(t));
  if (thai) {
    if (/^ใคร/.test(t)) return /[?!]$/.test(t) ? t : `${t}?`;
    t = t.replace(/[?!.]+$/, '').replace(/มากที่สุด$/, '').trim();
    return `ใครน่าจะ${t}มากที่สุด?`;
  }
  if (!/^who\b/i.test(t)) t = `Who is most likely to ${t.replace(/^(most likely to|likely to|to)\s+/i, '')}`;
  if (!/[?!.]$/.test(t)) t += '?';
  return t[0].toUpperCase() + t.slice(1);
}

function toItem(game: GameId, raw: string, lang: Lang): Omit<ContentItem, 'id'> {
  if (game === 'mostlikely') return { text: mostLikelyText(raw, lang) };
  if (game === 'wyr') {
    const [a, b] = raw.split(' | ');
    return { text: wyrTitle(lang), a, b };
  }
  if (game === 'liar') {
    const [text, liarText] = raw.split(' || ');
    return { text, liarText };
  }
  return { text: raw };
}

/** Key used to avoid repeats. */
export function contentKey(game: GameId, item: Pick<ContentItem, 'text' | 'a' | 'b'>): string {
  return game === 'wyr' ? `${item.a ?? ''}|${item.b ?? ''}`.toLowerCase() : (item.text ?? '').toLowerCase();
}

export function bankSize(game: GameId, category: CategoryChoice, lang: Lang = 'en'): number {
  const bank = rawFor(game, lang);
  return categoriesFor(category).reduce((n, c) => n + bank[c].length, 0);
}

/**
 * Picks a random prompt for the game, skipping keys in `exclude`.
 * When everything in the category was used, it falls back to any unused prompt, then to repeats.
 */
export function generateContent(
  game: GameId,
  category: CategoryChoice,
  exclude: Set<string> = new Set(),
  rand: () => number = Math.random,
  lang: Lang = 'en',
): (Omit<ContentItem, 'id'> & { category: CategoryId }) | null {
  const bank = rawFor(game, lang);
  const pool = (cats: CategoryId[]) =>
    cats.flatMap((c) => bank[c].map((raw) => ({ c, item: toItem(game, raw, lang) })));
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const cats = categoriesFor(category);
  for (const candidates of [pool(cats), pool(fallbackFor(category))]) {
    const fresh = candidates.filter((x) => !exclude.has(contentKey(game, x.item)));
    if (fresh.length) {
      const p = pick(fresh);
      return { ...p.item, category: p.c };
    }
  }
  const all = pool(cats);
  if (!all.length) return null;
  const p = pick(all);
  return { ...p.item, category: p.c };
}

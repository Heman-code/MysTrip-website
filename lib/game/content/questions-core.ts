// The 63 core questions (Bible: "Question banks"), 9 per chapter.
// Transcribed from the Bible; every change to its wording is listed in
// docs/last-trip-standing/CONTENT-CHANGES.md. SERVER ONLY (see types.ts).

import type { ChapterPools } from "./types";

export const CORE: ChapterPools = {
  // ── Chapter 1: 2:13 AM ── sets NOISE, no deaths ─────────────────────────
  1: [
    {
      id: "1.1",
      text: "Three slow knocks on your door. A pause. Three more. Nobody says anything.",
      options: [
        { label: 'Ask "Who is it?"', outcome: "HIT", noise: "LOUD", line: "It didn't answer. It just learned which room was awake." },
        { label: "Lights off, wake the squad with a hand on the shoulder", outcome: "SAFE", noise: "QUIET" },
        { label: "Open the door a crack, chain still on", outcome: "HIT", noise: "LOUD", line: "The chain held. The hinge squeaked like a pressure cooker." },
        { label: "Play music to drown it out", outcome: "HIT", noise: "LOUD", line: "Bold choice. Your playlist now has fans outside." },
      ],
    },
    {
      id: "1.2",
      text: 'Your friend wakes up and says "Bro what\'s happening" at full volume.',
      options: [
        { label: "Hand over their mouth, finger on your lips", outcome: "SAFE", noise: "QUIET" },
        { label: "Explain everything calmly, in full sentences", outcome: "SAFE", noise: "LOUD" },
        { label: "Throw a pillow at their face", outcome: "SAFE", noise: "QUIET" },
        { label: '"SHHHHH!"', outcome: "SAFE", noise: "LOUD" },
      ],
    },
    {
      id: "1.3",
      text: "The {host} is standing outside your window in the {weather}, facing the wall. {He} hasn't moved in ten minutes.",
      options: [
        { label: "Knock on the glass to check on {him}", outcome: "HIT", noise: "LOUD", line: "{He} turned around. Very slowly. Very interested." },
        { label: "Close the curtain, slowly", outcome: "SAFE", noise: "QUIET" },
        { label: "Take a photo for the group chat", outcome: "HIT", noise: "LOUD", line: "Flash was on. Flash is always on." },
        { label: "Watch {him} without moving", outcome: "SAFE", noise: "QUIET" },
      ],
    },
    {
      id: "1.4",
      text: "One bar of network for one second. You can send one thing.",
      options: [
        { label: "A voice note to your family", outcome: "SAFE", noise: "LOUD" },
        { label: "Your live location to the squad group", outcome: "SAFE", noise: "QUIET" },
        { label: "Call 112", outcome: "SAFE", noise: "LOUD" },
        { label: 'Text the unknown number: "who is this"', outcome: "SAFE", noise: "QUIET" },
      ],
    },
    {
      id: "1.5",
      text: "Someone in the next room is banging on the shared wall, begging for help.",
      options: [
        { label: "Bang back so they know you're there", outcome: "HIT", noise: "LOUD", line: "Now the whole floor knows two rooms are awake." },
        { label: "Whisper through the wall", outcome: "SAFE", noise: "QUIET" },
        { label: "Drag the cupboard against your door", outcome: "SAFE", noise: "LOUD" },
        { label: "Stay silent and listen", outcome: "SAFE", noise: "QUIET" },
      ],
    },
    {
      id: "1.6",
      text: "Glass breaks downstairs. Footsteps on the stairs. Slow. Dragging.",
      options: [
        { label: "Hide under the bed", outcome: "SAFE", noise: "QUIET" },
        { label: 'Shout "Who\'s there?"', outcome: "HIT", noise: "LOUD", line: "Horror movie rule number one, and you broke it in Chapter 1." },
        { label: "Stand behind the door holding the kettle", outcome: "SAFE", noise: "QUIET" },
        { label: "Run into the bathroom and lock it", outcome: "SAFE", noise: "LOUD" },
      ],
    },
    {
      id: "1.7",
      text: "The squad needs a plan, fast. It's pitch dark and everyone is panicking.",
      options: [
        { label: "Whisper the plan in a tight circle", outcome: "SAFE", noise: "QUIET" },
        { label: "Type it in Notes and pass the phone around", outcome: "SAFE", noise: "QUIET" },
        { label: "Switch on the room light so everyone can see", outcome: "HIT", noise: "LOUD", line: "A lit window at 2 AM. You basically put up a signboard." },
        { label: "Let the loudest friend take charge", outcome: "SAFE", noise: "LOUD" },
      ],
    },
    {
      id: "1.8",
      text: "Your 5 AM sunrise-trek alarm is still set. Phone at 40%.",
      options: [
        { label: "Turn the alarm off", outcome: "SAFE", noise: "QUIET" },
        { label: "Leave it, you'll be awake anyway", outcome: "SAFE", noise: "LOUD" },
        { label: "Put the phone on silent", outcome: "SAFE", noise: "QUIET" },
        { label: "Switch the phone off to save battery", outcome: "SAFE", noise: "QUIET" },
      ],
    },
    {
      id: "1.9",
      text: 'Something scratches at the window. Your friend whispers, "Relax, it\'s a monkey."',
      options: [
        { label: "Agree and try to sleep", outcome: "HIT", noise: "QUIET", line: "It was not a monkey." },
        { label: "Open the window to shoo it", outcome: "HIT", noise: "LOUD", line: "You opened a window. In a zombie story." },
        { label: "Freeze and watch the shadow", outcome: "SAFE", noise: "QUIET" },
        { label: "Throw a shoe at the glass", outcome: "HIT", noise: "LOUD", line: "Lost a shoe, gained a follower." },
      ],
    },
  ],

  // ── Chapter 2: The Room ── sets ITEM (+VIAL), all SAFE ───────────────────
  2: [
    {
      id: "2.1",
      text: "You have to leave the room. Your bag has space for exactly one thing.",
      options: [
        { label: "Power bank with a built-in torch", outcome: "SAFE", item: "LIGHT", itemName: "power bank" },
        { label: "The {host}'s key ring from the reception hook", outcome: "SAFE", item: "KEY", itemName: "key ring" },
        { label: "The first-aid box, with a sealed glass vial inside", outcome: "SAFE", item: "MED", itemName: "first-aid box", vial: true },
        { label: "A Swiss knife", outcome: "SAFE", item: "TOOL", itemName: "Swiss knife" },
      ],
    },
    {
      id: "2.2",
      text: "The {host}'s cabinet is open. You grab one thing before the footsteps reach the door.",
      options: [
        { label: "A headlamp", outcome: "SAFE", item: "LIGHT", itemName: "headlamp" },
        { label: "A heavy master key labelled ROOF", outcome: "SAFE", item: "KEY", itemName: "master key" },
        { label: "A roll of bandages and antiseptic", outcome: "SAFE", item: "MED", itemName: "roll of bandages" },
        { label: "A screwdriver set", outcome: "SAFE", item: "TOOL", itemName: "screwdriver set" },
      ],
    },
    {
      id: "2.3",
      text: "Your squad dumps every bag on the bed. You get first pick.",
      options: [
        { label: "Candle and a lighter", outcome: "SAFE", item: "LIGHT", itemName: "candle" },
        { label: 'A spare key on a keychain that says "Store room"', outcome: "SAFE", item: "KEY", itemName: "spare key" },
        { label: 'A first-aid pouch, its vial labelled "Do not use unless—"', outcome: "SAFE", item: "MED", itemName: "first-aid pouch", vial: true },
        { label: "A trekking pole", outcome: "SAFE", item: "TOOL", itemName: "trekking pole" },
      ],
    },
    {
      id: "2.4",
      text: "The friend who always overpacks offers you one thing from their bag. Of course they packed these.",
      options: [
        { label: "A camping lantern", outcome: "SAFE", item: "LIGHT", itemName: "camping lantern" },
        { label: 'A bunch of random keys "just in case"', outcome: "SAFE", item: "KEY", itemName: "bunch of random keys" },
        { label: "Painkillers, ORS and a strange little vial from a local chemist", outcome: "SAFE", item: "MED", itemName: "strip of painkillers", vial: true },
        { label: "Duct tape and a hammer", outcome: "SAFE", item: "TOOL", itemName: "hammer" },
      ],
    },
    {
      id: "2.5",
      text: "The power is out. You're feeling around in the dark kitchen of the {stay}.",
      options: [
        { label: "A box of matches", outcome: "SAFE", item: "LIGHT", itemName: "box of matches" },
        { label: "The key to the back door, hanging by the gas stove", outcome: "SAFE", item: "KEY", itemName: "back-door key" },
        { label: "The kitchen first-aid kit", outcome: "SAFE", item: "MED", itemName: "first-aid kit" },
        { label: "A rolling pin. Heavy one.", outcome: "SAFE", item: "TOOL", itemName: "rolling pin" },
      ],
    },
    {
      id: "2.6",
      text: "A backpacker left their bag in your room and never came back for it.",
      options: [
        { label: "Their torch, still working", outcome: "SAFE", item: "LIGHT", itemName: "torch" },
        { label: "Their bike key and a gate key on one ring", outcome: "SAFE", item: "KEY", itemName: "bike key" },
        { label: 'A medical kit, a vial, and a note: "for bites only"', outcome: "SAFE", item: "MED", itemName: "medical kit", vial: true },
        { label: "A folding shovel", outcome: "SAFE", item: "TOOL", itemName: "folding shovel" },
      ],
    },
    {
      id: "2.7",
      text: "You have 10 seconds. What does your gut say to grab?",
      options: [
        { label: "Light", outcome: "SAFE", item: "LIGHT", itemName: "light" },
        { label: "Keys", outcome: "SAFE", item: "KEY", itemName: "bunch of keys" },
        { label: "Medicine", outcome: "SAFE", item: "MED", itemName: "medicine strip" },
        { label: "Something to hit with", outcome: "SAFE", item: "TOOL", itemName: "thing to hit with" },
      ],
    },
    {
      id: "2.8",
      text: "The reception desk is empty. The drawer is half open.",
      options: [
        { label: "A torch with fresh batteries", outcome: "SAFE", item: "LIGHT", itemName: "torch" },
        { label: "The master key for every door here", outcome: "SAFE", item: "KEY", itemName: "master key" },
        { label: "The {host}'s medicine box, with one unlabelled vial", outcome: "SAFE", item: "MED", itemName: "medicine box", vial: true },
        { label: "A crowbar from under the desk", outcome: "SAFE", item: "TOOL", itemName: "crowbar" },
      ],
    },
    {
      id: "2.9",
      text: "Someone's tiffin bag, a phone, and three things on the table. You take one.",
      options: [
        { label: "The phone, for its torch", outcome: "SAFE", item: "LIGHT", itemName: "phone torch" },
        { label: "The car key next to it", outcome: "SAFE", item: "KEY", itemName: "car key" },
        { label: "A small zip pouch: bandages, pills, and one vial", outcome: "SAFE", item: "MED", itemName: "zip pouch of pills", vial: true },
        { label: "The steel tiffin box. It's surprisingly heavy.", outcome: "SAFE", item: "TOOL", itemName: "tiffin box" },
      ],
    },
  ],

  // ── Chapter 3: The Stay ── sets STRANGER on 5 questions, first deaths ────
  3: [
    {
      id: "3.1",
      strangerName: "backpacker",
      text: "A backpacker is crouched by the stairs, crying, holding her ankle. The only way down is past her.",
      options: [
        { label: "Help her up and take her with you", outcome: "HIT", stranger: "HELPED", scratched: true, line: "Carrying her slowed you down and something caught your sleeve. Remember her, though." },
        { label: "Tell her where the exit is and keep moving", outcome: "SAFE", stranger: "IGNORED" },
        { label: "Step past her quietly", outcome: "SAFE", stranger: "IGNORED" },
        { label: 'Lock her in the store room "for her own safety"', outcome: "SAFE", stranger: "LOCKED" },
      ],
    },
    {
      id: "3.2",
      text: "The {host} is in the corridor, facing the wall, swaying slightly. {He}'s between you and the stairs.",
      options: [
        { label: "Ask {him} if {he}'s okay", outcome: "FATAL", line: "Polite till the end. {He} didn't return the favour." },
        { label: "Slide past behind {him}, back to the wall", outcome: "SAFE" },
        { label: "Throw something down the corridor to distract {him}", outcome: "SAFE" },
        { label: "Go back to the room and wait it out", outcome: "HIT", line: "Waiting is a plan. It's just a bad one." },
      ],
    },
    {
      id: "3.3",
      strangerName: "delivery guy",
      text: "A delivery guy is hammering on the {stay}'s glass door from outside. Something is coming up {street} behind him.",
      options: [
        { label: "Let him in, fast", outcome: "SAFE", stranger: "HELPED" },
        { label: "Interview him through the glass first", outcome: "HIT", stranger: "HELPED", line: "You asked three questions. The thing behind him only needed one second." },
        { label: "Keep it locked, point him to the back gate", outcome: "SAFE", stranger: "IGNORED" },
        { label: "Lights off, pretend nobody's here", outcome: "SAFE", stranger: "LOCKED" },
      ],
    },
    {
      id: "3.4",
      strangerName: "kid",
      text: "The exit door is jammed. A kid from room 4 is watching you from their doorway, holding a stuffed toy.",
      options: [
        { label: "Take the kid with you through their window", outcome: "SAFE", stranger: "HELPED" },
        { label: "Tell the kid to lock their door and wait", outcome: "SAFE", stranger: "IGNORED" },
        { label: "Use the kid's window yourself and leave them there", outcome: "SAFE", stranger: "LOCKED" },
        { label: "Force the jammed door with your shoulder", outcome: "HIT", stranger: "IGNORED", line: "Doors open in movies. Doors in {location} do not." },
      ],
    },
    {
      id: "3.5",
      text: "The power is flickering. Lift or stairs?",
      options: [
        { label: "Lift, it's faster", outcome: "FATAL", line: "The power went at the second floor. So did you." },
        { label: "Stairs, one step at a time", outcome: "SAFE" },
        { label: "Slide down the banister", outcome: "HIT", line: "Fun for three seconds. Your ankle has filed a complaint." },
        { label: "Wait for someone else to go first", outcome: "HIT", line: "Someone did go first. You heard how that went." },
      ],
    },
    {
      id: "3.6",
      strangerName: "traveller",
      text: 'A traveller in the common room grabs your arm. "Please. I know a safe place. Follow me."',
      options: [
        { label: "Follow him", outcome: "HIT", stranger: "HELPED", line: "His safe place was a bathroom with a tiny window. You fit. Barely." },
        { label: "Take him with you, but you lead", outcome: "SAFE", stranger: "HELPED" },
        { label: "Pull your arm free and go", outcome: "SAFE", stranger: "IGNORED" },
        { label: "Shove him off and lock the common room behind you", outcome: "SAFE", stranger: "LOCKED" },
      ],
    },
    {
      id: "3.7",
      text: "Three ways out of the {stay}.",
      options: [
        { label: "Up to the rooftop to see what's happening", outcome: "SAFE" },
        { label: "Main door, straight out", outcome: "HIT", line: "The main door is where everyone runs. Everyone." },
        { label: "Back door through the kitchen", outcome: "SAFE" },
        { label: "Jump from the first-floor window", outcome: "HIT", line: "You landed fine. Your knee and your phone did not." },
      ],
    },
    {
      id: "3.8",
      strangerName: "other squad",
      text: "A squad from another college is in the corridor, arguing loudly about what to do.",
      options: [
        { label: "Join them, a bigger group is safer", outcome: "HIT", stranger: "HELPED", line: "Bigger group, bigger noise. Nine people cannot whisper." },
        { label: "Calm them down, then move out together", outcome: "SAFE", stranger: "HELPED" },
        { label: "Slip past while they argue", outcome: "SAFE", stranger: "IGNORED" },
        { label: "Lock the corridor door behind you to slow down whatever follows", outcome: "SAFE", stranger: "LOCKED" },
      ],
    },
    {
      id: "3.9",
      text: "The {host} is lying at the bottom of the stairs, not moving. The gate keys are on {his} belt.",
      options: [
        { label: "Check if {he}'s breathing", outcome: "FATAL", line: "{He} wasn't breathing. {He} was waiting." },
        { label: "Grab the keys off {his} belt, quickly", outcome: "HIT", scratched: true, line: "You got the keys. {He} got your sleeve." },
        { label: "Leave the keys, find another exit", outcome: "SAFE" },
        { label: "Poke {him} with something long first", outcome: "SAFE" },
      ],
    },
  ],

  // ── Chapter 4: The Streets ── checks NOISE (QUIET / LOUD) ────────────────
  4: [
    {
      id: "4.1",
      text: "{Street} is empty. Too empty. You have to cross it.",
      options: [
        { label: "Go through a building, shutting each door behind you", quiet: "SAFE", loud: "SAFE" },
        { label: "Sprint across", quiet: "HIT", loud: "HIT", line: "Running in chappals at 3 AM. All of {street} heard it." },
        { label: "Hide behind a parked car and wait", quiet: "SAFE", loud: "FATAL", loudLine: "STANDARD" },
        { label: "Take {ride}", quiet: "HIT", loud: "SAFE", quietLine: "You were invisible. Then you started an engine." },
      ],
    },
    {
      id: "4.2",
      text: "A crowd of them shuffles around the corner, 50 metres away. They haven't seen you. Yet.",
      options: [
        { label: "Lie flat under a vehicle", quiet: "SAFE", loud: "FATAL", loudLine: "STANDARD" },
        { label: "Back away slowly, eyes on them", quiet: "SAFE", loud: "HIT", loudLine: "STANDARD" },
        { label: "Climb onto the nearest wall", quiet: "SAFE", loud: "SAFE" },
        { label: "Throw a stone the other way", quiet: "HIT", loud: "SAFE", quietLine: "Nobody knew you were there until you started throwing things." },
      ],
    },
    {
      id: "4.3",
      text: "A shop's shutter is half open. Inside: water, snacks, and a phone-charging point.",
      options: [
        { label: "Duck in and hide behind the counter", quiet: "SAFE", loud: "HIT", loudLine: "STANDARD" },
        { label: "Grab two bottles of water, out in 10 seconds", quiet: "SAFE", loud: "SAFE" },
        { label: "Pull the shutter down behind you", quiet: "HIT", loud: "HIT", line: "A shutter is the loudest object in India." },
        { label: "Charge your phone for five minutes", quiet: "HIT", loud: "FATAL", line: "Five minutes at 12%. You died at 14%." },
      ],
    },
    {
      id: "4.4",
      text: "A street dog plants itself in front of you and starts barking.",
      options: [
        { label: "Freeze until it stops", quiet: "SAFE", loud: "HIT", loudLine: "STANDARD" },
        { label: "Give it a biscuit", quiet: "SAFE", loud: "SAFE" },
        { label: "Shout at it to shut up", quiet: "HIT", loud: "HIT", line: "You out-barked the dog. Congratulations." },
        { label: "Run", quiet: "HIT", loud: "SAFE", quietLine: "You ran from a dog. The dog loved that. Everything that heard the chase loved it more." },
      ],
    },
    {
      id: "4.5",
      text: "A friend's phone starts ringing. Unknown number.",
      options: [
        { label: "Answer it", quiet: "HIT", loud: "HIT", line: "It was the same unknown number. It only said: I told you." },
        { label: "Cut the call and switch it off", quiet: "SAFE", loud: "SAFE" },
        { label: "Let it ring, it'll stop", quiet: "HIT", loud: "FATAL", line: "Ten rings. Ten invitations." },
        { label: "Throw it far away as bait", quiet: "HIT", loud: "SAFE", quietLine: "You lost a phone and your cover at the same time." },
      ],
    },
    {
      id: "4.6",
      text: "{Ride} is parked by the road with the keys still in it.",
      options: [
        { label: "Start it and go", quiet: "HIT", loud: "SAFE", quietLine: "The engine woke up the whole street. Including the street." },
        { label: "Push it silently downhill before starting it", quiet: "SAFE", loud: "SAFE" },
        { label: "Crouch behind it and wait", quiet: "SAFE", loud: "FATAL", loudLine: "You hid behind {ride}. Everything that followed your noise knew exactly where to look." },
        { label: "Honk to call other survivors", quiet: "HIT", loud: "HIT", line: "Honking at 3 AM. Even the zombies were offended." },
      ],
    },
    {
      id: "4.7",
      text: "The {weather} gets worse. You can see five metres, at most.",
      options: [
        { label: "Hold hands in a chain and move slowly", quiet: "SAFE", loud: "HIT", loudLine: "STANDARD" },
        { label: "Split up to cover more ground", quiet: "HIT", loud: "HIT", line: "Never split up. Every movie has told you this." },
        { label: "Wait in a doorway until it clears", quiet: "SAFE", loud: "FATAL", loudLine: "STANDARD" },
        { label: "Duck into the nearest building and shut the door", quiet: "SAFE", loud: "SAFE" },
      ],
    },
    {
      id: "4.8",
      text: 'Someone on a balcony above hisses: "Up here! Climb the pipe!"',
      options: [
        { label: "Climb up", quiet: "SAFE", loud: "SAFE" },
        { label: 'Shout back, "Is it safe up there?"', quiet: "HIT", loud: "HIT", line: "They said yes. So did everything else on the street." },
        { label: "Ignore them and keep walking", quiet: "SAFE", loud: "HIT", loudLine: "STANDARD" },
        { label: "Throw your bag up first, then climb", quiet: "HIT", loud: "SAFE", quietLine: "The bag landed like a drum." },
      ],
    },
    {
      id: "4.9",
      text: "Running footsteps behind you. Fast ones. So they're not all slow.",
      options: [
        { label: "Duck into a narrow lane and hold your breath", quiet: "SAFE", loud: "FATAL", loudLine: "STANDARD" },
        { label: "Turn around and face it", quiet: "HIT", loud: "HIT", line: "Brave. Not smart, but brave." },
        { label: "Keep running towards the lights", quiet: "HIT", loud: "SAFE", quietLine: "You'd been quiet all night. Then you sprinted towards the brightest spot on the street." },
        { label: "Climb the nearest wall", quiet: "SAFE", loud: "SAFE" },
      ],
    },
  ],

  // ── Chapter 5: The Encounter ── checks ITEM ──────────────────────────────
  5: [
    {
      id: "5.1", keyItem: "LIGHT",
      text: "The only way forward is a pitch-black underpass. Something is breathing in there.",
      options: [
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Feel your way along the wall", outcome: "HIT", scratched: true, line: "Something felt its way along you, too." },
        { label: "Run through it as fast as you can", outcome: "FATAL", line: "Running blind into a breathing tunnel. Bold." },
        { label: "Use your phone screen as a light", outcome: "HIT", line: "Two percent battery. It died halfway, and so nearly did you." },
      ],
    },
    {
      id: "5.2", keyItem: "LIGHT",
      text: "A power cut. The {stay} next door has a basement where survivors are hiding. The stairs are dark.",
      options: [
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Call out to the survivors", outcome: "FATAL", line: "They answered. So did the basement's other guests." },
        { label: "Count the steps by touch", outcome: "HIT", line: "Step eleven was missing. You found out personally." },
        { label: "Wait for your eyes to adjust", outcome: "HIT", line: "Your eyes adjusted. Theirs never needed to." },
      ],
    },
    {
      id: "5.3", keyItem: "LIGHT",
      text: "Something is moving in the bushes. You need to know what it is before you pass.",
      options: [
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Throw a stone into the bushes", outcome: "HIT", line: "It came out to see who was throwing stones." },
        { label: "Walk past quickly and hope", outcome: "FATAL", line: "Hope is not a strategy. It was, however, your last one." },
        { label: "Go the long way around", outcome: "HIT", line: "The long way was very long." },
      ],
    },
    {
      id: "5.4", keyItem: "KEY",
      text: "A locked gate. On the other side, the road to {landmark}. Behind you, they're coming.",
      options: [
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Climb over the gate", outcome: "HIT", scratched: true, line: "You made it over. Your jeans did not." },
        { label: "Shake the gate until the lock breaks", outcome: "FATAL", line: "The lock was fine. You were not." },
        { label: "Look for another way round", outcome: "HIT", line: "The other way round went right past them." },
      ],
    },
    {
      id: "5.5", keyItem: "KEY",
      text: "The rooftop door is locked. It's the only way off this floor.",
      options: [
        // The Bible's special line ("Remember the ROOF key? Someone in Chapter 2
        // took the power bank instead...") only fits a player who took the
        // power bank, so the standard failure template is used instead.
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Break the small window next to it", outcome: "HIT", scratched: true, line: "The glass broke loudly. Your sleeve caught on the way through." },
        { label: "Hide in the stairwell and hope", outcome: "FATAL", line: "Stairwells have two ends. They came up both." },
        { label: "Go back down and find another floor", outcome: "HIT", line: "Every other floor had the same idea as you. And worse company." },
      ],
    },
    {
      id: "5.6", keyItem: "MED",
      text: "Your friend slipped and hurt their leg badly. They can't keep up, and every limping step is loud.",
      options: [
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Tie your scarf around it tightly", outcome: "HIT", line: "A scarf is not a bandage. The limp got worse, and louder." },
        { label: "Leave them and go for help", outcome: "FATAL", line: "Help never came. Neither did you, back." },
        { label: "Carry them on your back", outcome: "HIT", line: "Two people, one pair of legs. Yours gave out first." },
      ],
    },
    {
      id: "5.7", keyItem: "MED",
      text: "You twisted your ankle jumping a wall. Every step hurts.",
      options: [
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Keep walking on it", outcome: "HIT", line: "You walked on a twisted ankle. Your ankle disagreed, loudly." },
        { label: "Sit and rest for a while", outcome: "FATAL", line: "You rested. They didn't." },
        { label: "Ask a friend to support you", outcome: "HIT", line: "Three working legs between two people. Slow ones." },
      ],
    },
    {
      id: "5.8", keyItem: "TOOL",
      text: "One of them has your friend pinned against a wall. You have about three seconds.",
      options: [
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Pull your friend away by the arm", outcome: "HIT", scratched: true, line: "Your friend came free. Your sleeve didn't." },
        { label: "Scream to distract it", outcome: "HIT", line: "It was distracted. So were the twelve behind it." },
        { label: "Freeze", outcome: "FATAL", line: "Three seconds is not much. You used all of them." },
      ],
    },
    {
      id: "5.9", keyItem: "TOOL",
      text: "A shutter on the only shop with water is jammed shut. You need water, badly.",
      options: [
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Kick it until it gives", outcome: "HIT", line: "It gave. So did your cover." },
        { label: "Skip the water", outcome: "HIT", line: "Dehydration is also a horror story." },
        { label: "Crawl in through the gap at the bottom", outcome: "FATAL", line: "Halfway in, you met the shop's current owner." },
      ],
    },
  ],

  // ── Chapter 6: Trust ── TELLs (bitten players get The Bite instead) ──────
  6: [
    {
      id: "6.1",
      text: "Half a litre of water left. A long walk ahead. Your friend asks for some.",
      options: [
        { label: "Share half", outcome: "SAFE" },
        { label: "Say the bottle's empty", outcome: "SAFE", tell: "Someone lied about what was in their bag." },
        { label: "Drink it all now, before it's an issue", outcome: "HIT", line: "Cramps. Instant karma." },
        { label: "Give them all of it", outcome: "HIT", line: "Generous and dehydrated." },
      ],
    },
    {
      id: "6.2",
      text: "A survivors' jeep stops. One seat left. You or your squadmate.",
      options: [
        { label: "Give the seat to your friend", outcome: "HIT", line: "You walked. It was a long walk." },
        { label: "Take it", outcome: "SAFE", tell: "Someone took the last seat without looking back." },
        { label: "Both squeeze in, it's India", outcome: "SAFE", line: "There is always one more seat." },
        { label: "Neither. The squad sticks together on foot", outcome: "HIT", line: "Loyal. Also a very long walk on very tired legs." },
      ],
    },
    {
      id: "6.3",
      text: "You're holed up in a shop till sunrise. Someone has to stay awake on watch.",
      options: [
        { label: "Volunteer to watch alone, by the door", outcome: "SAFE", tell: "Someone volunteered to stay awake, alone, away from the group." },
        { label: "Take turns in pairs", outcome: "SAFE" },
        { label: "Everyone sleeps, the door's barricaded", outcome: "HIT", line: "The barricade was a plastic chair." },
        { label: "Pretend to be asleep so someone else does it", outcome: "SAFE", tell: "Someone pretended to be asleep." },
      ],
    },
    {
      id: "6.4",
      text: "Someone bangs on the shop door, begging to be let in. They might be bitten.",
      options: [
        { label: "Let them in", outcome: "HIT", line: "They were bitten. They were also very apologetic." },
        { label: "Check their arms through the glass first", outcome: "SAFE" },
        { label: "Keep the door shut", outcome: "SAFE", tell: "Someone voted to leave a person outside." },
        { label: "Pass food out through the gap", outcome: "SAFE" },
      ],
    },
    {
      id: "6.5",
      text: 'Your friend keeps scratching their arm. "Mosquito bite," they say.',
      options: [
        { label: "Believe them", outcome: "SAFE" },
        { label: "Ask to see it", outcome: "SAFE" },
        { label: "Quietly move your sleeping spot away from them", outcome: "SAFE", tell: "Someone moved their sleeping spot away from the group." },
        { label: "Tie them up, just in case", outcome: "HIT", line: "It was a mosquito bite. Your friendship did not survive." },
      ],
    },
    {
      id: "6.6",
      text: "One chocolate bar left between all of you.",
      options: [
        { label: "Split it equally", outcome: "SAFE" },
        { label: "Hide it for later", outcome: "SAFE", tell: "Someone has a hidden stash." },
        { label: "Give it to whoever looks weakest", outcome: "SAFE" },
        { label: "Eat it in the dark before anyone notices", outcome: "SAFE", tell: "Someone ate something alone in the dark." },
      ],
    },
    {
      id: "6.7",
      text: "Your sleeve is torn and there's a red mark on your arm. It's from the fence earlier. Probably.",
      options: [
        { label: "Show the squad straight away", outcome: "SAFE" },
        { label: "Roll your sleeve down and say nothing", outcome: "SAFE", tell: "Someone kept their sleeve rolled down all night." },
        { label: "Clean it with whatever you have", outcome: "SAFE" },
        { label: "Panic quietly in a corner", outcome: "HIT", line: "It was the fence. You lost a heart to anxiety." },
      ],
    },
    {
      id: "6.8",
      text: 'A radio crackles: "Rescue at {landmark} at sunrise. Anyone infected will not be taken."',
      options: [
        { label: "Tell everyone", outcome: "SAFE" },
        { label: "Keep it to yourself till morning", outcome: "SAFE", tell: "Someone heard the radio and kept it to themselves." },
        { label: "Switch the radio off to save battery", outcome: "SAFE" },
        { label: "Turn the volume up so everyone hears", outcome: "HIT", line: "Everyone heard. Everyone." },
      ],
    },
    {
      id: "6.9",
      text: "You find a phone with one bar and enough battery for one call.",
      options: [
        { label: "Call your family", outcome: "SAFE" },
        { label: "Call for rescue", outcome: "SAFE" },
        { label: "Save it for an emergency, tell nobody", outcome: "SAFE", tell: "Someone is hiding a working phone." },
        { label: "Hand it to whoever is leading", outcome: "SAFE" },
      ],
    },
  ],

  // ── Chapter 7: Sunrise ── STRANGER returns first (see story.ts) ──────────
  7: [
    {
      id: "7.1",
      text: "Rescue trucks at {landmark}. Soldiers are checking everyone's arms before they board.",
      options: [
        { label: "Roll up your sleeves and walk up", outcome: "SAFE" },
        { label: "Drift to the back of the line", outcome: "SAFE", tell: "Someone drifted to the back of the line at the checkpoint." },
        { label: "Sneak onto a truck from the side", outcome: "FATAL", line: "They don't miss the sneaky ones." },
        { label: "Argue that your group is obviously fine", outcome: "HIT", line: "You argued with a soldier at a checkpoint. The line moved without you." },
      ],
    },
    {
      id: "7.2",
      text: "Two ways to {landmark}: through the market (short) or along the back roads (long).",
      options: [
        { label: "The market", outcome: "HIT", line: "Markets are crowded. Even now." },
        { label: "The back roads", outcome: "SAFE" },
        { label: "Wait for full daylight first", outcome: "HIT", line: "The trucks don't wait for full daylight." },
        { label: "Follow the other survivors you can see", outcome: "SAFE" },
      ],
    },
    {
      id: "7.3",
      text: 'Your squadmate sits down. "I can\'t walk anymore."',
      options: [
        { label: "Carry them", outcome: "HIT", line: "You carried them two kilometres. Your back will remember this trip." },
        { label: "Rest together for ten minutes", outcome: "SAFE" },
        { label: "Go ahead alone and send help back", outcome: "SAFE", tell: "Someone wanted to go ahead alone." },
        { label: "Drag them up by the arm", outcome: "HIT", line: "They got up. The friendship stayed down." },
      ],
    },
    {
      id: "7.4",
      text: "A survivor with a scooter offers you a ride, in exchange for what you took from the room.",
      options: [
        { label: "Give it to them", outcome: "SAFE", tradesItem: true },
        { label: "Refuse", outcome: "HIT", line: "You kept your stuff and lost the ride. It was a long, slow hour." },
        { label: "Promise, take the ride, then run", outcome: "HIT", line: "They also had a promise. It was faster than you." },
        { label: "Offer something else instead", outcome: "SAFE" },
      ],
    },
    {
      id: "7.5",
      text: "You count heads. Someone's not with you.",
      options: [
        { label: "Go back for them", outcome: "HIT", line: "They were fine. They'd taken a shortcut. You took the long way twice." },
        { label: "Wait ten minutes", outcome: "SAFE" },
        { label: "Keep going, they'll catch up", outcome: "SAFE", tell: "Someone didn't want to wait for the group." },
        { label: "Shout their name", outcome: "HIT", line: "You shouted their name. Something else answered." },
      ],
    },
    {
      id: "7.6",
      text: "The last bridge to {landmark}. It creaks. One person at a time.",
      options: [
        { label: "Go first", outcome: "SAFE" },
        { label: "Insist on going last", outcome: "SAFE", tell: "Someone insisted on going last, behind everyone." },
        { label: "Everyone at once, it's faster", outcome: "FATAL", line: "Bridges have weight limits. So do miracles." },
        { label: "Lightest person first, to test it", outcome: "SAFE" },
      ],
    },
    {
      id: "7.7",
      text: 'A soldier shouts: "Anyone in your group bitten? Speak now."',
      options: [
        { label: '"No."', outcome: "SAFE" },
        { label: "Look at your squad before answering", outcome: "SAFE", tell: "Someone looked at the others before answering the soldier." },
        { label: '"I don\'t know."', outcome: "HIT", line: "Wrong answer at a checkpoint." },
        { label: "Say nothing", outcome: "SAFE", tell: "Someone said nothing when the soldier asked." },
      ],
    },
    {
      id: "7.8",
      text: "A news drone hovers overhead, filming the survivors.",
      options: [
        { label: "Wave at it", outcome: "SAFE" },
        { label: "Turn your face away", outcome: "SAFE", tell: "Someone hid their face from the camera." },
        { label: "Flash an SOS with whatever you have", outcome: "SAFE" },
        { label: "Ignore it and keep walking", outcome: "SAFE" },
      ],
    },
    {
      id: "7.9",
      text: "The sun is up. A figure stands at {landmark}, not moving.",
      options: [
        { label: "Walk up slowly, hands where they can see them", outcome: "SAFE" },
        { label: "Run to it", outcome: "HIT", line: "It was a soldier. A very startled soldier." },
        { label: "Send one person ahead first", outcome: "SAFE" },
        { label: "Hide and watch for a while", outcome: "HIT", line: "You watched for ten minutes. The last truck left in nine." },
      ],
    },
  ],
};

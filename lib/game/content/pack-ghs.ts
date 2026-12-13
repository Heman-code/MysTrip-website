// Secret location pack: MUJ campus, GHS hostel (Bible: "Location packs").
// 14 questions, 2 per chapter. SERVER ONLY (see types.ts).

import type { PackPools } from "./types";

export const ghsIntro =
  "28 December. Winter vacation. GHS is almost empty. Your parents said no to the MysTrip trip. \"Padhai karo.\" " +
  "So here you are: your squad, one room, Maggi from a kettle you're not supposed to have, a horror movie on a laptop. " +
  "The mess shut at 9. The guard at the flap barrier waved goodnight. " +
  "2:13 AM. The corridor speakers crackle on. Nobody is touching the mic.";

export const ghsPack: PackPools = {
  1: [
    {
      id: "GHS-G1.1",
      text: 'The corridor PA crackles. A warden\'s voice, shaking: "All residents stay in your rooms. Do not open your doors for—" A scream. Then the PA keeps playing the sound of someone breathing.',
      options: [
        { label: "Step into the corridor to see who's on the PA", outcome: "HIT", noise: "LOUD", line: "The corridor CCTV saw you. So did everything else on your floor." },
        { label: "Lock the door and jam the study chair under the handle", outcome: "SAFE", noise: "QUIET" },
        { label: "Call the warden's office", outcome: "SAFE", noise: "LOUD" },
        { label: "Shut the laptop, kill the lights, sit on the floor", outcome: "SAFE", noise: "QUIET" },
      ],
    },
    {
      id: "GHS-G1.2",
      text: "From your window you can see the block entrance. The flap barrier keeps beeping. Someone is walking into it, again and again, like they forgot how barriers work.",
      options: [
        { label: "Shout down to the security guard", outcome: "HIT", noise: "LOUD", line: "The guard looked up. So did the person at the barrier. The guard, it turns out, was the person at the barrier." },
        { label: "Record a voice note for the block group explaining it", outcome: "SAFE", noise: "LOUD" },
        { label: "Watch with the lights off", outcome: "SAFE", noise: "QUIET" },
        { label: 'Text the block group: "who is at the barrier??"', outcome: "SAFE", noise: "QUIET" },
      ],
    },
  ],
  2: [
    {
      id: "GHS-G2.1",
      text: "Sixty seconds in your room before you run.",
      options: [
        { label: "The emergency light from the corridor wall", outcome: "SAFE", item: "LIGHT", itemName: "emergency light" },
        { label: "The terrace key a senior copied in second year", outcome: "SAFE", item: "KEY", itemName: "terrace key" },
        { label: "Your roommate's mom-packed medicine box, with one vial nobody can read", outcome: "SAFE", item: "MED", itemName: "medicine box", vial: true },
        { label: "The electric kettle you're not supposed to have", outcome: "SAFE", item: "TOOL", itemName: "electric kettle" },
      ],
    },
    {
      id: "GHS-G2.2",
      text: "The warden's office on the ground floor is open, the door swinging.",
      options: [
        { label: "The big torch from the night rounds", outcome: "SAFE", item: "LIGHT", itemName: "big torch" },
        { label: "The master key bunch for the whole block", outcome: "SAFE", item: "KEY", itemName: "master key bunch" },
        { label: "The first-aid box with a sealed vial taped inside the lid", outcome: "SAFE", item: "MED", itemName: "first-aid box", vial: true },
        { label: "The fire extinguisher by the door", outcome: "SAFE", item: "TOOL", itemName: "fire extinguisher" },
      ],
    },
  ],
  3: [
    {
      id: "GHS-G3.1",
      text: "The lift on your floor pings. The doors slide open by themselves. Empty. The light inside flickers. Auto-rescue lifts, you remember. Rescue for who, though?",
      options: [
        { label: "Take the lift down", outcome: "FATAL", line: "Auto-rescue rescued the lift. Not you." },
        { label: "Fire-exit staircase, quietly", outcome: "SAFE" },
        { label: "Main staircase, fast", outcome: "HIT", line: "Main stairs, main traffic." },
        { label: "Stay on your floor and wait", outcome: "HIT", line: "The floor didn't stay empty for long." },
      ],
    },
    {
      id: "GHS-G3.2",
      strangerName: "fresher",
      text: 'A fresher from the floor below is sitting outside your door in a hoodie, whispering: "Please. My roommate is... not my roommate anymore."',
      options: [
        { label: "Take him with you, holding his hand", outcome: "HIT", stranger: "HELPED", line: "He cried on every staircase. Remember him at sunrise." },
        { label: "Take him, but he walks in front", outcome: "SAFE", stranger: "HELPED" },
        { label: "Step over him and go", outcome: "SAFE", stranger: "IGNORED" },
        { label: "Take the other stairs and lock the corridor door behind you", outcome: "SAFE", stranger: "LOCKED" },
      ],
    },
  ],
  4: [
    {
      id: "GHS-G4.1",
      text: "To reach the university side you have to cross the main road. The underpass, or straight across between the stalled trucks?",
      options: [
        { label: "The underpass", quiet: "SAFE", loud: "FATAL", loudLine: "Underpasses echo. Something has followed you since Chapter 1, and now it could hear you twice." },
        { label: "Across the road, between the trucks", quiet: "HIT", loud: "SAFE", quietLine: "You crossed the main road in the open. Quiet doesn't help when you're the only thing moving." },
        { label: "Slip into the parents' guesthouse and bolt the door", quiet: "SAFE", loud: "SAFE" },
        { label: "Wait in the security cabin at the gate", quiet: "HIT", loud: "HIT", line: "The cabin had a guard in it. Formerly a guard." },
      ],
    },
    {
      id: "GHS-G4.2",
      text: "The mess lights are on. Someone inside is banging steel plates in a slow rhythm. You haven't eaten since the Maggi.",
      options: [
        { label: "Sneak in the back way for food", quiet: "SAFE", loud: "FATAL", loudLine: "STANDARD" },
        { label: "Skip it, keep moving", quiet: "SAFE", loud: "SAFE" },
        { label: "Bang a plate back to see if it's a survivor", quiet: "HIT", loud: "HIT", line: "Not a survivor. Very excited to meet you, though." },
        { label: "Grab chips from the night canteen counter on the way", quiet: "HIT", loud: "SAFE", quietLine: "The packet crackled. Of course it crackled." },
      ],
    },
  ],
  5: [
    {
      id: "GHS-G5.1", keyItem: "KEY",
      text: 'A helicopter is circling the hostel. The only way up is your block\'s terrace door, locked since the "incident" everyone still talks about.',
      options: [
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Climb up to the terrace using the fire hose", outcome: "HIT", scratched: true, line: "The hose held. Your palms have opinions now." },
        { label: "Bang on the door in case someone's on the terrace", outcome: "FATAL", line: "Someone was on the terrace." },
        { label: "Go back down and wave from the ground", outcome: "HIT", line: "The helicopter didn't see you. Something on the ground did." },
      ],
    },
    {
      id: "GHS-G5.2", keyItem: "TOOL",
      text: "Something in a security uniform is stuck in the flap barrier, arms reaching through. It's the only way out of the block.",
      options: [
        { kind: "use", label: "Use what you took from the room", onMiss: "HIT" },
        { label: "Squeeze through the gap by the side gate", outcome: "HIT", scratched: true, line: "You fit through the gap. Most of your hoodie did too." },
        { label: "Wait for it to wander off", outcome: "FATAL", line: "It doesn't wander. It waits. Same as it did on duty." },
        { label: "Climb the boundary wall behind the block", outcome: "HIT", line: "GHS walls are taller from the outside. Your knee knows now." },
      ],
    },
  ],
  6: [
    {
      id: "GHS-G6.1",
      text: 'Three people from the other block text your squad group: "We\'re stuck. Can we come to you?" The rules say no visitors after 10 PM. The rules did not plan for this.',
      options: [
        { label: "Yes, and send them the safe route", outcome: "SAFE" },
        { label: "Tell them to stay where they are", outcome: "SAFE", tell: "Someone told other survivors to stay away." },
        { label: "Go and get them yourself", outcome: "HIT", line: "Very heroic. Very far." },
        { label: "Leave it on seen", outcome: "SAFE", tell: "Someone left a cry for help on seen." },
      ],
    },
    {
      id: "GHS-G6.2",
      text: 'Your roommate, the one who never cleans, is coughing in the corner. "Jaipur dust, bro."',
      options: [
        { label: "Believe him. It is always the Jaipur dust.", outcome: "SAFE" },
        { label: "Give him your mask", outcome: "SAFE" },
        { label: "Drag your mattress to the other side of the room", outcome: "SAFE", tell: "Someone moved their mattress away from the group." },
        { label: "Make him show you his arms", outcome: "HIT", line: "It was the dust. He will never forgive you." },
      ],
    },
  ],
  7: [
    {
      id: "GHS-G7.1",
      text: 'Army trucks are lined up on the Ajmer road near Thikariya toll plaza. A loudspeaker: "Last convoy, 6:30."',
      options: [
        { label: "Walk along the service lane", outcome: "SAFE" },
        { label: "Take a campus e-rickshaw", outcome: "HIT", line: "Top speed 25. Battery 3%." },
        { label: "Cut through the fields behind campus", outcome: "HIT", line: "The fields were not empty." },
        { label: "Wait at the gate for the university buses", outcome: "FATAL", line: "The buses are on vacation too." },
      ],
    },
    {
      id: "GHS-G7.2",
      text: 'Your phone finally gets network. 46 missed calls from home. One text from your mom: "Beta, we should have let you go on the MysTrip trip."',
      options: [
        { label: "Call back while walking", outcome: "HIT", line: "You said 'Hello? HELLO?' eleven times. Loudly." },
        { label: 'Text "I\'m okay. Love you." and keep moving', outcome: "SAFE" },
        { label: "Send your live location", outcome: "SAFE" },
        { label: "Ignore it, focus", outcome: "SAFE", tell: "Someone ignored 46 calls from home." },
      ],
    },
  ],
};

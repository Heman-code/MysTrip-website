// The 11 locations (Bible: "Locations").
//
// Fill rules, so the same template reads correctly everywhere:
// - `street`, `landmark` and `ride` carry their own article ("the beach road",
//   "a rented Activa"); templates never put "the"/"a" in front of them.
// - `stay`, `host` carry no article; templates write "the {stay}", "a {stay}".
// - `weather` is a noun phrase that can "get worse" and be "blamed".
//   The Bible's original weather description is kept in `mood`.
// - A capitalised placeholder ({Street}, {Ride}) capitalises the fill.
// - {he}/{He}/{his}/{him} follow the host's pronoun.

import type { Location } from "./types";
import { ghsPack, ghsIntro } from "./pack-ghs";

export interface LocationRow extends Location {
  /** Shown on the squad card and in the lobby. */
  name: string;
  hostPronoun: "he" | "she";
  /** The Bible's {weather} text, for ambience copy only. */
  mood: string;
}

export const LOCATIONS: readonly LocationRow[] = [
  {
    id: "manali", name: "Manali", weight: 98, secret: false, hostPronoun: "he",
    mood: "light snow, 2 degrees",
    fill: {
      location: "Manali", stay: "wooden homestay in Old Manali", host: "homestay uncle",
      street: "the slope down to Mall Road", landmark: "the Hadimba Temple clearing",
      ride: "a Bolero with snow chains", weather: "snow",
    },
  },
  {
    id: "goa", name: "Goa", weight: 98, secret: false, hostPronoun: "he",
    mood: "humid, music from somewhere",
    fill: {
      location: "Goa", stay: "beach shack hostel in Anjuna", host: "hostel manager",
      street: "the beach road", landmark: "Chapora Fort",
      ride: "a rented Activa", weather: "sea haze",
    },
  },
  {
    id: "jaisalmer", name: "Jaisalmer", weight: 98, secret: false, hostPronoun: "he",
    mood: "cold desert wind",
    fill: {
      location: "Jaisalmer", stay: "desert camp near Sam", host: "camp owner",
      street: "the dunes between the tents", landmark: "the fort's main gate",
      ride: "a camel cart and one old Gypsy", weather: "desert wind",
    },
  },
  {
    id: "kashmir", name: "Kashmir", weight: 98, secret: false, hostPronoun: "he",
    mood: "freezing fog over the lake",
    fill: {
      location: "Kashmir", stay: "houseboat lodge on Dal Lake", host: "houseboat owner",
      street: "the floating walkway", landmark: "the Shankaracharya Temple steps",
      ride: "a shikara", weather: "fog over the lake",
    },
  },
  {
    id: "meghalaya", name: "Meghalaya", weight: 98, secret: false, hostPronoun: "she",
    mood: "heavy rain, no network",
    fill: {
      location: "Meghalaya", stay: "homestay near the Shillong peak road", host: "Khasi homestay aunty",
      street: "the wet hill road", landmark: "Police Bazaar square",
      ride: "a shared Sumo", weather: "rain",
    },
  },
  {
    id: "rishikesh", name: "Rishikesh", weight: 98, secret: false, hostPronoun: "he",
    mood: "river mist",
    fill: {
      location: "Rishikesh", stay: "riverside hostel near Laxman Jhula", host: "hostel caretaker",
      street: "the bridge lane", landmark: "the Ganga ghat",
      ride: "a rafting van", weather: "river mist",
    },
  },
  {
    id: "udaipur", name: "Udaipur", weight: 98, secret: false, hostPronoun: "he",
    mood: "cold night, kites stuck on wires",
    fill: {
      location: "Udaipur", stay: "rooftop guesthouse near Lake Pichola", host: "guesthouse owner",
      street: "the narrow lanes behind the ghat", landmark: "the City Palace gate",
      ride: "an auto with no driver", weather: "mist off the lake",
    },
  },
  {
    id: "ladakh", name: "Ladakh", weight: 98, secret: false, hostPronoun: "he",
    mood: "minus 8 degrees, thin air",
    fill: {
      location: "Ladakh", stay: "guesthouse in Leh", host: "guesthouse owner",
      street: "the market road", landmark: "Shanti Stupa",
      ride: "a Royal Enfield with half a tank", weather: "freezing dust",
    },
  },
  {
    id: "mumbai", name: "Mumbai", weight: 98, secret: false, hostPronoun: "he",
    mood: "sticky sea breeze",
    fill: {
      location: "Mumbai", stay: "budget hotel in Colaba", host: "night receptionist",
      street: "the street to Marine Drive", landmark: "the Gateway of India",
      ride: "a black-and-yellow taxi", weather: "sea mist",
    },
  },
  {
    id: "kerala", name: "Kerala", weight: 98, secret: false, hostPronoun: "he",
    mood: "thick plantation fog",
    fill: {
      location: "Kerala", stay: "tea estate homestay in Munnar", host: "estate caretaker",
      street: "the tea garden path", landmark: "the estate's old church",
      ride: "a jeep with no roof", weather: "plantation fog",
    },
  },
  {
    id: "muj-ghs", name: "MUJ campus, GHS hostel", weight: 20, secret: true, hostPronoun: "he",
    mood: "winter vacation night, 6 degrees, campus nearly empty",
    intro: ghsIntro,
    pack: ghsPack,
    fill: {
      location: "Jaipur", stay: "GHS block", host: "block warden",
      street: "the hostel road past the mess", landmark: "the university main gate, across the underpass",
      ride: "a campus e-rickshaw", weather: "winter fog",
    },
  },
];

export function getLocation(id: string): LocationRow | undefined {
  return LOCATIONS.find((l) => l.id === id);
}

// Input data only. Layouts, including edits, use the same planner and run API.
export const examples = [
  {
    title: "Badge pickup",
    openDesks: ["West Desk", "East Desk"],
    signs: [
      { name: "A", location: "West lobby", from: "West Desk", to: "B" },
      { name: "B", location: "Main atrium", from: "A", to: "C" },
      { name: "C", location: "East lobby", from: "B", to: "East Desk" },
    ],
  },
  {
    title: "Workshop check-in",
    openDesks: ["Hall 1", "Hall 2"],
    signs: [
      { name: "A", location: "Entrance", from: "Hall 1", to: "B" },
      { name: "B", location: "Ticket counter", from: "A", to: "C" },
      { name: "C", location: "Escalators", from: "B", to: "Hall 2" },
      { name: "E", location: "Gallery", from: "B", to: "D" },
      { name: "D", location: "Side door", from: "E", to: "C" },
    ],
  },
  {
    title: "Festival wristbands",
    openDesks: ["Pavilion", "Box office"],
    signs: [
      { name: "01", location: "Food court", from: "Pavilion", to: "02" },
      { name: "02", location: "Meetup point", from: "01", to: "Box office" },
      { name: "03", location: "Merch stand", from: "04", to: "02" },
      { name: "04", location: "Train exit", from: "Pavilion", to: "03" },
    ],
  },
];

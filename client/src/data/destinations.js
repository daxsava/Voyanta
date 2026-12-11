// Display metadata for the destinations Voyanta supports.
// Photos are hot-linked from Unsplash (free licence); `photo(w)` asks the CDN for a resized copy.

const unsplash =
  (id) =>
  (w = 1200) =>
    `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=75`;

export const DESTINATIONS = {
  udaipur: {
    name: "Udaipur",
    code: "UDR",
    region: "Rajasthan",
    tagline: "Lake palaces & golden-hour rooftops",
    coords: "24.58°N 73.71°E",
    photo: unsplash("1615836245337-f5b9b2303f10"),
  },
  jaipur: {
    name: "Jaipur",
    code: "JAI",
    region: "Rajasthan",
    tagline: "Pink sandstone, bazaars & forts",
    coords: "26.91°N 75.79°E",
    photo: unsplash("1477587458883-47145ed94245"),
  },
  goa: {
    name: "Goa",
    code: "GOI",
    region: "Konkan Coast",
    tagline: "Palm-lined beaches & long sunsets",
    coords: "15.30°N 74.12°E",
    photo: unsplash("1512343879784-a960bf40e7f2"),
  },
  manali: {
    name: "Manali",
    code: "KUU",
    region: "Himachal Pradesh",
    tagline: "Snow peaks, pine forests & cafés",
    coords: "32.24°N 77.19°E",
    photo: unsplash("1712388430474-ace0c16051e2"),
  },
  kerala: {
    name: "Kerala",
    code: "COK",
    region: "Malabar Coast",
    tagline: "Backwaters, houseboats & tea hills",
    coords: "9.93°N 76.26°E",
    photo: unsplash("1602216056096-3b40cc0c9944"),
  },
};

export const DESTINATION_LIST = Object.values(DESTINATIONS);

const FALLBACK = {
  name: "Somewhere new",
  code: "VOY",
  region: "India",
  tagline: "Your next story starts here",
  coords: "",
  photo: unsplash("1524492412937-b28074a5d7da"),
};

export const LOGIN_PHOTO = unsplash("1624554305378-0f440dd3a8c1");

export function getDestination(city) {
  const key = (city || "").toLowerCase().trim();
  if (key === "kerela") return DESTINATIONS.kerala;
  return DESTINATIONS[key] || { ...FALLBACK, name: city || FALLBACK.name };
}

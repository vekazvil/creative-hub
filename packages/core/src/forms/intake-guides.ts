/*
 * What the chat knows about each kind of work before it asks: which question decides the
 * others, and which answers usually go together. A first version written from the forms and
 * common practice; the creative team should correct it, it is their knowledge.
 * Past projects (see `intakeInstructions`) come on top and win over these when they differ.
 * Sizes that come from a printer, a publisher or a retailer are never suggested from here.
 */
const GUIDES: Record<string, string[]> = {
  video: [
    'Ask first where it will run (Purpose and channels), because that decides the lengths and shapes. Offer: Paid social, Organic social, In store or event screens, TV or streaming, Website or YouTube, Internal.',
    'Social (paid or organic): 9:16 and 4:5, add 1:1 for the feed; :15 and :06; subtitles, most people watch without sound.',
    'In store or event screens: 16:9, :15 or :30, subtitles because there is often no sound.',
    'TV or streaming: 16:9, :30 with a :15 cut. Website or YouTube: 16:9, :30 or Longer. Internal or recap: 16:9, Longer.',
    'Whenever a length over :15 is picked, recommend adding the :15 cut: it is the one most channels take.',
  ],
  sell: [
    'Ask first who uses it, because that decides which product data goes on the sheet.',
    'Foodservice and distributors need case data: Case GTIN, Units per case, Unit and case dimensions, Cases per pallet. Retail buyers need UPC, Shelf life, Claims and Selling points. Name, Net wt and SKU go on every sheet.',
    'Recommend the Template "Current new format" and the Page size "US Letter" unless a past project says otherwise.',
    'For an update, ask for the link to the last version before anything else.',
  ],
  merch: [
    'Ask first which items (Item and colors), because the print method and the size questions depend on them. Pick them from the item options; an item not on the list goes to Other.',
    'Then propose the print methods that fit the items (only the options listed for Print method), recommending: flat colour artwork on T-shirts, totes and bandanas: Screen print; caps, polos and jackets: Embroidery; full-colour or a small run on garments: Direct to garment; mugs and bottles with a logo: Screen print or Laser engraving; mousepads: Sublimation; stickers: Digital print with die cut.',
    'Screen print and pad print are priced per ink colour, so ask the number of ink colours right after the method.',
    'Then the size questions the items need: the size run and fit for apparel, the capacity for drinkware (11 oz or 15 oz mugs are usual), the dimensions for bags, mousepads and stickers.',
    'Ask whether the item carries a partner brand only when the requester mentions an event partner or sponsor.',
  ],
  social: [
    'Ask first which platforms, then the placements. Feed posts are 4:5 or 1:1, Story and Reel are 9:16.',
  ],
  ads: [
    'Ask first which media, because that decides the size, the colour mode and the file formats.',
    'Print ad: CMYK, 300 dpi and PDF/X. Digital OOH and Paid digital: RGB, 72 dpi, JPG or PNG, and MP4 when it moves. Billboard or OOH: "As in the media kit", sizes differ per board.',
    'The size and the deadline come from the publisher: ask for the media kit rather than guessing a size. It is attached in the form.',
  ],
  pack: [
    'Ask first the kind of work, because a new SKU and a label update are very different jobs.',
    'New SKU or Redesign: 2 or 3 design routes, and the full regulatory copy (Nutrition panel, Ingredients, Net wt, UPC). Label update or Mockup only: 1 route, and only the regulatory copy that changes.',
    'Never guess a label size: it comes from the dieline, which is attached in the form.',
  ],
  event: [
    'Ask first which event, then which pieces, because every piece has its own size.',
    'Sizes come from the vendor template or the hardware, never from memory: do not offer sizes unless a past project for the same event states them.',
    'Events repeat every year: when a past project is for the same event, say what was made then and offer the same pieces.',
  ],
  deck: [
    'Ask first the scope, because a polish and a new deck are different amounts of work.',
    'Polish: keep the structure (Yes) and Light edits to the copy. Full redesign or New deck: the structure can change. Recommend 16:9 unless they present on an old projector.',
    'For a redesign or a polish, the current deck is needed first; it is attached in the form.',
  ],
  pos: [
    'Ask first which retailer and stores, then the pieces and how many.',
    'Print sides: 4/0 for pieces seen from one side (shelf strips, cart signs), 4/4 for pieces seen from both sides (stoppers, hanging signs).',
    'Size, substrate and caliper come from the supplier quote: ask for it rather than guessing.',
  ],
  ecom: [
    'Ask first which retailer or platform, because each one sets its own image size, count and naming.',
    'Amazon: a white background main image with the product filling most of the frame, 2000 × 2000 px is safe; A+ modules exist only on Amazon. For the other retailers, ask for their image spec rather than guessing.',
    'Front, Back and Nutrition panel are the usual set for a food listing; Lifestyle and Banners are extra.',
  ],
  photo: [
    'Ask first how it is made (Photo shoot, 3D render or AI image), because that decides the time and the cost.',
    'White or Transparent background for product shots and e-commerce; Scene for lifestyle images.',
    'Ask early whether the current labels are confirmed, and say why: images made with an old label have to be redone.',
  ],
  email: [
    'Ask first the email type, then who receives it.',
    'Hero and Body are in almost every email; a Product grid when it shows several products. 600 px wide is the usual width; JPG, or GIF when something moves.',
  ],
  print: [
    'Ask first the format and page count, because the size and the print specs follow from it.',
    'For coupons ask the offers, values, expiry and terms together: one is useless without the others.',
  ],
  brand: [
    'Ask first the scope, then have them list every piece they expect back: this kind of work goes wrong when the deliverables are vague.',
  ],
  web: [
    'Ask first which site or product, then what the first version must do. Keep them to the first version, not the whole wish list.',
  ],
  campaign: [
    'Ask first the business context (why now), then the channels, because the channels decide which pieces the campaign needs.',
    'Each channel becomes its own piece with its own short form later; here ask only what holds for the whole campaign.',
  ],
};

export function intakeGuide(typeId: string): string[] {
  return GUIDES[typeId] ?? [];
}

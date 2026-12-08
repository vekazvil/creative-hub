/*
 * What the chat knows about each kind of work before it asks: which question decides the
 * others, and which answers usually go together. A first version written from the forms and
 * common practice; the creative team should correct it, it is their knowledge.
 * Past projects (see `intakeInstructions`) come on top and win over these when they differ.
 * Sizes that come from a printer, a publisher or a retailer are never suggested from here.
 */
const GUIDES: Record<string, string[]> = {
  video: [
    'Ask first where it will run, because that decides the lengths and shapes.',
    'Then suggest the usual set yourself: 16:9, 9:16, 4:5 and 1:1, with the :15 cut as the priority. Social (paid or organic): 9:16 and 4:5, add 1:1 for the feed; :15 and :06. In store or event screens: 16:9, :15 or :30. OTT or TV: 16:9, :30 with a :15 cut. Website or YouTube: 16:9, :30 or Longer.',
    'Then ask which products appear and whether the footage or assets already exist, and last the on-screen text, music and voice-over in one question.',
  ],
  sell: [
    'Ask first who it is for (a retail buyer, foodservice, e-commerce or a named retailer), because that decides which data goes on the sheet.',
    'Then the format and size: Print PDF or Digital, US Letter unless a past project says otherwise.',
    'Only for a spec sheet ask which data it must show. Foodservice and distributors need case data (Case GTIN, Units per case, Unit and case dimensions, Cases per pallet); retail buyers need UPC, Shelf life, Claims and Selling points.',
    'For an update, ask for the link to the previous sheet before anything else.',
  ],
  merch: [
    'Ask first which items (Item and colors), because the print method and the size questions depend on them. Pick them from the item options; an item not on the list goes to Other.',
    'Then propose the print methods that fit the items (only the options listed for Print method), recommending: flat colour artwork on T-shirts, totes and bandanas: Screen print; caps, polos and jackets: Embroidery; full-colour or a small run on garments: Direct to garment; mugs and bottles with a logo: Screen print or Laser engraving; mousepads: Sublimation; stickers: Digital print with die cut.',
    'Screen print and pad print are priced per ink colour, so ask the number of ink colours right after the method.',
    'Then the size questions the items need: the size run and fit for apparel, the capacity for drinkware (11 oz or 15 oz mugs are usual), the dimensions for bags, mousepads and stickers.',
    'Ask whether the item carries a partner brand only when the requester mentions an event partner or sponsor.',
  ],
  social: [
    'Ask first which platforms, then the placements and how many assets. Feed posts are 4:5 or 1:1, Story and Reel are 9:16.',
    'Never ask for the caption or the CTA: the creative team writes them. Hashtags and handles are optional.',
    'Ask for the giveaway details, with the legal checks it needs, only when the request is a giveaway.',
  ],
  ads: [
    'Ask the publication or placement, then the size and specifications, then the insertion or run dates.',
    'The size and the specifications come from the media owner: ask for the media kit rather than guessing. It is attached in the form.',
  ],
  pack: [
    'Ask the SKUs first and, for an update, exactly what changes.',
    'The label size comes from the dieline and the printer or copacker specifications: never guess them. The dieline is attached in the form.',
    'Always ask whether a legal or compliance check is needed and who approves it: packaging with unclear approval had to be redone.',
    'The production and print lead time is part of the dates: ask it, and say when the final files date leaves no room for it.',
  ],
  event: [
    'Ask first the event name, its dates and location, then the items with the size of each, then the ship-by date.',
    'Sizes come from the vendor template or the hardware, never from memory: do not offer sizes unless a past project for the same event states them.',
    'The print lead time has to fit before the ship-by date: say so when the dates are too close.',
    'Events repeat every year: when a past project is for the same event, say what was made then and offer the same items.',
  ],
  deck: [
    'Ask first the purpose and the audience; the meeting date is the date of this type.',
    'Then whether an existing deck is the base (it is uploaded in the form) and what to improve: content, images or structure.',
    'Then how many slides, if they know, and who supplies the content or the structure.',
  ],
  pos: [
    'Ask the retailer, the items (shelf talker, shipper, display) with quantities, the size or dieline, the in-store date and who prints it.',
    'The print lead time has to fit before the in-store date: ask it and say when the dates are too close.',
  ],
  ecom: [
    'Ask first the retailer or platform, then the list of SKUs or ASINs and the image types: main image, A+ content or attribute thumbnails.',
    'Ask whether it is a new listing or an update, and which listing: extra thumbnails for an existing listing are an update, not a new brief.',
    'Ask for any compliance rule of the platform rather than guessing it.',
  ],
  photo: [
    'Ask the shots and angles, the background and where the images will be used. The SKUs or UPCs are the products of the request.',
    'Ask early whether the physical product is available: without it there is no shoot.',
  ],
  email: [
    'Ask only the send date, the list or audience, and the links. The requester often writes the copy and needs one hero image.',
  ],
  print: [
    'Ask the format and page count and the quantity. For coupons ask the offers, values, expiry and terms together.',
  ],
  brand: [
    'Ask first the scope, then have them list every piece they expect back: this kind of work goes wrong when the deliverables are vague.',
  ],
  web: [
    'Ask first which site or product, then what the first version must do. Keep them to the first version, not the whole wish list.',
  ],
  campaign: [
    'Ask once, for the whole campaign: the business necessity (why now) and the strategy.',
    'Each channel becomes its own piece with its own short form later; here ask only what holds for the whole campaign.',
  ],
};

export function intakeGuide(typeId: string): string[] {
  return GUIDES[typeId] ?? [];
}

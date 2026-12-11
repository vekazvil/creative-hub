import { describe, expect, it } from 'vitest';

import {
  applyIntakeTurn,
  askOrder,
  chatFields,
  chatTitle,
  emptyIntakeState,
  formatReply,
  intakeInstructions,
  intakeQuestion,
  languageSample,
  summarizeIntake,
  type IntakeTurn,
} from './intake';
import { TEST_BRANDS } from '../testing/brands';
import { buildBrief } from './brief';
import { buildSections } from './sections';
import { intakeGuide } from './intake-guides';
import { getWorkType, orderedWorkTypes } from './work-types';

const turn = (t: Partial<IntakeTurn>): IntakeTurn => ({
  reply: '',
  workType: null,
  mode: null,
  answers: [],
  stillMissing: [],
  question: null,
  ready: false,
  ...t,
});

describe('applyIntakeTurn', () => {
  it('sets the work type and keeps valid answers with their source', () => {
    const { state, rejected } = applyIntakeTurn(
      emptyIntakeState(),
      turn({
        workType: 'event',
        answers: [
          { fieldId: 'event_name', values: ['Pizza Expo'], source: 'chat', note: null },
          {
            fieldId: 'title',
            values: ['Pizza Expo banner'],
            source: 'ai',
            note: 'Written from the chat.',
          },
        ],
      }),
      TEST_BRANDS,
    );
    expect(state.workType).toBe('event');
    expect(state.values.event_name).toBe('Pizza Expo');
    expect(state.meta.title).toEqual({ source: 'ai', note: 'Written from the chat.' });
    expect(rejected).toEqual([]);
  });

  it('rejects unknown fields, invalid options, bad dates and unknown brands', () => {
    const { state, rejected } = applyIntakeTurn(
      { ...emptyIntakeState(), workType: 'event' },
      turn({
        answers: [
          { fieldId: 'nope', values: ['x'], source: 'chat', note: null },
          { fieldId: 'language', values: ['French'], source: 'chat', note: null },
          { fieldId: 'first_draft', values: ['next Friday'], source: 'chat', note: null },
          { fieldId: 'brand', values: ['99'], source: 'chat', note: null },
          { fieldId: 'pieces', values: ['Backdrop', 'Spaceship'], source: 'chat', note: null },
        ],
      }),
      TEST_BRANDS,
    );
    expect(rejected).toEqual(['nope', 'language', 'first_draft', 'brand']);
    expect(state.values.pieces).toEqual(['Backdrop']);
  });

  it('never accepts AI-suggested product data', () => {
    const { state, rejected } = applyIntakeTurn(
      { ...emptyIntakeState(), workType: 'sell' },
      turn({
        answers: [{ fieldId: 'products', values: ['UPC 123'], source: 'ai', note: 'guess' }],
      }),
      TEST_BRANDS,
    );
    expect(rejected).toEqual(['products']);
    expect(state.values.products).toBeUndefined();
  });

  it('ignores answers until a work type is known', () => {
    const { state, rejected } = applyIntakeTurn(
      emptyIntakeState(),
      turn({ answers: [{ fieldId: 'title', values: ['X'], source: 'chat', note: null }] }),
      TEST_BRANDS,
    );
    expect(state.values).toEqual({});
    expect(rejected).toEqual(['title']);
  });
});

describe('brands in the chat', () => {
  const sell = { ...emptyIntakeState(), workType: 'sell' };
  const brandTurn = (said: string) =>
    applyIntakeTurn(
      sell,
      turn({ answers: [{ fieldId: 'brand', values: [said], source: 'chat', note: null }] }),
      TEST_BRANDS,
    );

  it('resolves a code, a name without accents or a short code', () => {
    for (const said of ['01', 'La Costena', 'lc', 'LA COSTEÑA']) {
      expect(brandTurn(said).state.values.brand).toEqual(['01']);
    }
  });

  it('resolves another name and says which brand it is', () => {
    const { state } = brandTurn('Choco Milk');
    expect(state.values.brand).toEqual(['18']);
    expect(state.meta.brand?.note).toBe('“Choco Milk” is 18 CT · Chocomilk');
  });

  it('keeps several brands and sends only the unknown names to an admin', () => {
    const { state, unknownBrands } = brandTurn('La Costena, Choco Milk, Clemente Jacques');
    expect(state.values.brand).toEqual(['01', '18']);
    expect(unknownBrands).toEqual(['Clemente Jacques']);
  });

  it('clears the brand when an unknown one is named, and reports the name for an admin', () => {
    const { state, rejected, unknownBrands } = applyIntakeTurn(
      { ...sell, values: { brand: '18' }, meta: { brand: { source: 'chat' } } },
      turn({
        answers: [{ fieldId: 'brand', values: ['Clemente Jacques'], source: 'chat', note: null }],
      }),
      TEST_BRANDS,
    );
    expect(state.meta.brand).toBeUndefined();
    expect(state.values.brand).toBeUndefined();
    expect(rejected).toEqual(['brand']);
    expect(unknownBrands).toEqual(['Clemente Jacques']);
  });

  describe('products named in the chat', () => {
    const skus = [
      { brand: 'La Costena', sku: '203', name: 'Chipotle 6 10', thumbnailUrl: null },
      { brand: 'La Costena', sku: '412', name: 'Chipotle Peppers 12-12oz', thumbnailUrl: null },
      { brand: 'La Costena', sku: '20218', name: 'Carrots Sliced 12-14.1oz', thumbnailUrl: null },
      { brand: 'Totis', sku: '54539', name: 'Donitas 12-2oz', thumbnailUrl: null },
    ];
    const products = (values: string[], brand = '01') =>
      applyIntakeTurn(
        { ...sell, values: { brand }, meta: {} },
        turn({ answers: [{ fieldId: 'products', values, source: 'chat', note: null }] }),
        TEST_BRANDS,
        [],
        skus,
      ).state.values.products;

    it('picks the product of the list, also when the name arrives word by word', () => {
      const line = '203 · Chipotle 6 10 (La Costena)';
      expect(products(['chipotle 6 10'])).toBe(line);
      expect(products(['chipotle', '6', '10'])).toBe(line);
      expect(products(['203'])).toBe(line);
    });

    it('takes several products, and keeps what is not in the list as written', () => {
      expect(products(['chipotle 6 10, carrots sliced', 'New salsa verde'])).toBe(
        [
          '203 · Chipotle 6 10 (La Costena)',
          '20218 · Carrots Sliced 12-14.1oz (La Costena)',
          'New salsa verde',
        ].join('\n'),
      );
    });

    it('does not guess between several products, or take one of another brand', () => {
      expect(products(['chipotle'])).toBe('chipotle');
      expect(products(['donitas'])).toBe('donitas');
    });
  });

  it('does not send a made-up code to the admin', () => {
    expect(brandTurn('99').unknownBrands).toEqual([]);
  });

  it('never takes the approver, owner or responsible from the chat', () => {
    const people = [{ email: 'ana@vilore.com', name: 'Ana Ruiz', active: true }];
    const { state, rejected } = applyIntakeTurn(
      emptyIntakeState(),
      turn({
        workType: 'event',
        answers: ['approver', 'owner', 'responsible'].map((fieldId) => ({
          fieldId,
          values: ['Ana Ruiz'],
          source: 'chat' as const,
          note: null,
        })),
      }),
      TEST_BRANDS,
      people,
    );
    expect(rejected).toEqual(['approver', 'owner', 'responsible']);
    expect(state.values).toEqual({});
  });

  it('lists brands with their other names in the instructions', () => {
    const text = intakeInstructions(sell, '2026-11-05', 'Lucia', TEST_BRANDS);
    expect(text).toContain('- 01 LC · La Costeña (Costeña, La Costeña USA)');
  });
});

describe('intakeInstructions', () => {
  it('lists the catalog, and the fields once the type is known', () => {
    const base = intakeInstructions(emptyIntakeState(), '2026-11-05', 'Lucia', TEST_BRANDS);
    expect(base).toContain('- event: Event, sponsorship or trade show');
    expect(base).not.toContain('Form fields');
    const withType = intakeInstructions(
      { ...emptyIntakeState(), workType: 'event' },
      '2026-11-05',
      'Lucia',
      TEST_BRANDS,
    );
    expect(withType).toContain('- event_name (text, required): Event name');
    expect(withType).toContain('Today is 2026-11-05');
  });
});

describe('what the chat asks', () => {
  const video = { ...emptyIntakeState(), workType: 'video' };
  const sections = () => buildSections(getWorkType('video')!, 'new');

  it('leaves the people the creative team assigns out of the chat and the required questions', () => {
    const ids = chatFields(sections()).map((f) => f.id);
    expect(ids).toContain('point_of_contact');
    expect(ids).not.toContain('approver');
    expect(ids).not.toContain('owner');
    expect(ids).not.toContain('responsible');
    const text = intakeInstructions(video, '2026-11-05', 'Lucia', TEST_BRANDS);
    expect(text).not.toMatch(/^- (approver|owner|responsible) \(/m);
    expect(text).toContain('Never ask who approves the work');
  });

  it('keeps them off the form too, yet still shows them on requests sent before', () => {
    const ids = sections().flatMap((s) => s.fields.map((f) => f.id));
    expect(ids).not.toContain('approver');
    expect(ids).not.toContain('owner');
    expect(ids).not.toContain('responsible');
    const people = [{ email: 'ana@vilore.com', name: 'Ana Ruiz', active: true }];
    const labels = (values: Record<string, string | string[]>) =>
      buildBrief(getWorkType('video')!, 'new', { values }, 'Lucia', TEST_BRANDS, people)
        .flatMap((s) => s.rows)
        .map((r) => r.label);
    expect(labels({})).not.toContain('Owner');
    expect(labels({ owner: ['ana@vilore.com'] })).toContain('Owner');
  });

  it('asks what decides the brief first: brand, the type questions, then dates and wording', () => {
    const order = askOrder(sections()).map((f) => f.id);
    expect(order.slice(0, 3)).toEqual(['brand', 'where_it_will_run', 'aspect_ratios']);
    expect(order.indexOf('aspect_ratios')).toBeLessThan(order.indexOf('final_files'));
    expect(order.indexOf('final_files')).toBeLessThan(order.indexOf('objective'));
    expect(order.at(-1)).toBe('title');
    const text = intakeInstructions(
      { ...video, values: { brand: ['01'] } },
      '2026-11-05',
      'Lucia',
      TEST_BRANDS,
    );
    expect(text).toContain('most important first): where_it_will_run, aspect_ratios');
    expect(text).toContain('Ask first where it will run');
  });

  it('passes past projects on to the model', () => {
    const text = intakeInstructions(video, '2026-11-05', 'Lucia', TEST_BRANDS, [], [], {
      pastProjects: ['2025-06 · La Costeña · Recap video. Brief: 16:9 and 9:16'],
      languageSample: 'Necesito un video para La Costeña',
    });
    expect(text).toContain('wrote themselves: "Necesito un video para La Costeña"');
    expect(text).toContain('- 2025-06 · La Costeña · Recap video. Brief: 16:9 and 9:16');
  });

  it('shows every option of a choice question and keeps what the model recommends', () => {
    const q = intakeQuestion(
      video,
      {
        fieldId: 'aspect_ratios',
        why: 'That decides the edit.',
        options: [
          { value: '9:16', hint: 'Reels and Stories', recommended: true },
          { value: '21:9', hint: null, recommended: true },
        ],
      },
      { brands: TEST_BRANDS },
    );
    expect(q).toMatchObject({
      fieldId: 'aspect_ratios',
      multi: true,
      why: 'That decides the edit.',
    });
    expect(q!.options.map((o) => o.value)).toEqual(['16:9', '9:16', '4:5', '1:1']);
    expect(q!.options[1]).toEqual({
      value: '9:16',
      label: '9:16',
      hint: 'Reels and Stories',
      recommended: true,
    });
  });

  it('drops a question about a field that is answered, unknown or assigned by the team', () => {
    const ctx = { brands: TEST_BRANDS };
    const ask = (fieldId: string, state = video) =>
      intakeQuestion(state, { fieldId, why: null, options: [] }, ctx);
    expect(ask('owner')).toBeNull();
    expect(ask('nope')).toBeNull();
    expect(ask('footage_source', { ...video, values: { footage_source: ['Stock'] } })).toBeNull();
    expect(ask('footage_source')).not.toBeNull();
  });

  it('takes dates from the system and free answers from the model', () => {
    const dates = intakeQuestion(
      video,
      {
        fieldId: 'final_files',
        why: null,
        options: [{ value: '2026-01-01', hint: null, recommended: true }],
      },
      {
        brands: TEST_BRANDS,
        dates: { final_files: [{ date: '2026-12-18', hint: 'Usual pace' }] },
        usual: { draftDays: 6, finalDays: 12, samples: 14, label: 'video' },
      },
    );
    expect(dates!.options).toEqual([
      {
        value: 'Fri, Dec 18, 2026',
        label: 'Fri, Dec 18, 2026',
        hint: 'Usual pace',
        recommended: true,
      },
    ]);
    expect(dates!.usual?.finalDays).toBe(12);

    const text = intakeQuestion(
      { ...emptyIntakeState(), workType: 'photo' },
      {
        fieldId: 'where_the_images_will_be_used',
        why: null,
        options: [
          { value: 'Paid social', hint: null, recommended: false },
          { value: 'paid social', hint: null, recommended: false },
          { value: 'In store screens', hint: null, recommended: false },
        ],
      },
      { brands: TEST_BRANDS },
    );
    expect(text!.options.map((o) => o.value)).toEqual(['Paid social', 'In store screens']);
  });

  it('takes the language from what the requester wrote, not from tapped options', () => {
    const user = (content: string) => ({ role: 'user' as const, content });
    expect(
      languageSample([
        user('Necesito un video para La Costeña'),
        { role: 'assistant', content: '¿Dónde se va a usar?' },
        user('Paid social'),
        user('16:9, 9:16'),
      ]),
    ).toBe('Necesito un video para La Costeña');
    expect(languageSample([user('Video'), user('Now I would rather write in English')])).toBe(
      'Now I would rather write in English',
    );
    expect(languageSample([user('Sell sheet')])).toBe('Sell sheet');
    expect(languageSample([])).toBeUndefined();
  });

  it('offers the last versions from the board for an update, never a link from the model', () => {
    const update = { ...emptyIntakeState(), workType: 'sell', mode: 'update' as const };
    const q = intakeQuestion(
      update,
      {
        fieldId: 'current_file',
        why: null,
        options: [{ value: 'https://made-up.example/file', hint: null, recommended: true }],
      },
      {
        brands: TEST_BRANDS,
        files: [
          { title: 'Crispy Jalapeños sell sheet', url: 'https://drive.example/a', hint: '2026-09' },
        ],
      },
    );
    expect(q!.options).toEqual([
      {
        value: 'https://drive.example/a',
        label: 'Crispy Jalapeños sell sheet',
        hint: '2026-09',
        recommended: true,
      },
    ]);
    expect(
      intakeQuestion(
        update,
        { fieldId: 'current_file', why: null, options: [] },
        { brands: TEST_BRANDS },
      )!.options,
    ).toEqual([]);
  });

  it('has a guide for every work type', () => {
    for (const t of orderedWorkTypes()) expect(intakeGuide(t.id).length, t.id).toBeGreaterThan(0);
  });

  it('offers work types while the type is not known', () => {
    const q = intakeQuestion(
      emptyIntakeState(),
      {
        fieldId: 'work_type',
        why: null,
        options: [
          { value: 'video', hint: null, recommended: false },
          { value: 'Social media', hint: null, recommended: false },
          { value: 'Hologram', hint: null, recommended: false },
        ],
      },
      { brands: TEST_BRANDS },
    );
    expect(q!.options.map((o) => o.value)).toEqual(['Video or animation', 'Social media']);
  });
});

describe('summarizeIntake', () => {
  it('counts answers, AI suggestions and missing required questions', () => {
    const s = summarizeIntake({
      workType: 'brand',
      mode: 'new',
      values: { title: 'Brand book', language: 'English' },
      meta: { title: { source: 'ai' }, language: { source: 'chat' } },
    });
    expect(s).toMatchObject({ answered: 2, suggestions: 1 });
    expect(s!.missing).toBeGreaterThan(0);
  });
});

describe('formatReply', () => {
  it('puts each numbered question on its own line', () => {
    expect(formatReply('Got it. 1. Which SKUs? 2. What objective? 3. Who approves?')).toBe(
      'Got it.\n1. Which SKUs?\n2. What objective?\n3. Who approves?',
    );
    expect(formatReply('Got it.\n1. Which SKUs?\n2. Who approves?')).toBe(
      'Got it.\n1. Which SKUs?\n2. Who approves?',
    );
    expect(formatReply('We need 2 assets by Friday.')).toBe('We need 2 assets by Friday.');
    expect(formatReply('Thanks. 1) Which SKUs? 2) Who approves?')).toBe(
      'Thanks.\n1. Which SKUs?\n2. Who approves?',
    );
  });
});

describe('chatTitle', () => {
  it('uses the title, then the work type, then the first message', () => {
    const base = emptyIntakeState();
    expect(chatTitle({ ...base, values: { title: 'Pizza Expo banner' } }, 'hi')).toBe(
      'Pizza Expo banner',
    );
    expect(chatTitle({ ...base, workType: 'event' }, 'hi')).toBe(
      'Event, sponsorship or trade show',
    );
    expect(chatTitle(base, '  we need   something for the booth  ')).toBe(
      'we need something for the booth',
    );
    expect(chatTitle(base, 'x'.repeat(80))).toHaveLength(58);
  });
});

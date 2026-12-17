import 'server-only';

import type { StaticImageData } from 'next/image';

import accessKeyImg from './shots/access-key.webp';
import adminAccountsImg from './shots/admin-accounts.webp';
import adminDomainsImg from './shots/admin-domains.webp';
import adminHomeImg from './shots/admin-home.webp';
import adminMerchImg from './shots/admin-merch.webp';
import adminOutsideImg from './shots/admin-outside-people.webp';
import adminPeopleImg from './shots/admin-people.webp';
import adminProjectFeedbackImg from './shots/admin-project-feedback.webp';
import calendarImg from './shots/calendar.webp';
import chatImg from './shots/chat.webp';
import formCheckImg from './shots/form-check.webp';
import formDetailsBriefImg from './shots/form-details-brief.webp';
import formDetailsWhenImg from './shots/form-details-when.webp';
import ganttImg from './shots/gantt.webp';
import guestCheckImg from './shots/guest-check.webp';
import guestDescribeImg from './shots/guest-describe.webp';
import guestDetailsBriefImg from './shots/guest-details-brief.webp';
import guestDetailsWhenImg from './shots/guest-details-when.webp';
import guestPickFormImg from './shots/guest-pick-form.webp';
import guestSendImg from './shots/guest-send.webp';
import guestYourRequestsImg from './shots/guest-your-requests.webp';
import homeImg from './shots/home.webp';
import myRequestsImg from './shots/my-requests.webp';
import newRequestImg from './shots/new-request.webp';
import publicLinksImg from './shots/public-links.webp';
import requestPageImg from './shots/request-page.webp';
import requestSentImg from './shots/request-sent.webp';
import signInImg from './shots/sign-in.webp';
import toApproveImg from './shots/to-approve.webp';
import type {
  HelpAudience,
  HelpFaq,
  HelpGroup,
  HelpGuide,
  HelpPack,
  HelpQuestion,
  HelpScenario,
  HelpShot,
  HelpVideo,
} from './types';

/*
 * What the Help pages say, by role. This file stays on the server: a page asks for the pack of
 * its reader (`accountHelp`, `guestHelp`) and gets only the guides that reader may see, so an
 * employee's browser never receives how the admin pages work, and a guest's never receives the
 * app's.
 *
 * Screenshots are imported, not put in /public: their addresses carry a hash of the file, and
 * only the pages that show them name them.
 */

const shot = (img: StaticImageData, alt: string): HelpShot => ({
  src: img.src,
  width: img.width,
  height: img.height,
  blurDataURL: img.blurDataURL,
  alt,
});

// ───────────────────────────── Employees ─────────────────────────────

const EMPLOYEE_GUIDES: HelpGuide[] = [
  {
    slug: 'send-a-request',
    audience: 'employee',
    title: 'Send a request',
    lead: 'From “I need something” to “Request sent”, in three screens: what you need, the details, check and send.',
    minutes: 4,
    tone: 'peach',
    icon: 'send',
    steps: [
      {
        title: 'Say what you need',
        lead: 'Select New request in the menu. Describe the work in your own words, or pick the closest kind of work.',
        shot: shot(newRequestImg, 'The first screen of a new request: What do you need?'),
        tryIt: { label: 'Open New request', href: '/requests/new' },
        points: [
          {
            title: 'New request',
            text: 'The dark button at the top of the menu starts a request from any page.',
            x: 8.5,
            y: 23.1,
          },
          {
            title: 'Describe it',
            text: 'Type or paste your notes, e.g. “We need a retractable banner for Pizza Expo in Las Vegas, showing three foodservice products.” Your notes stay next to the form while you fill it in.',
            x: 45,
            y: 45.8,
          },
          {
            title: 'Suggest a type',
            text: 'Reads what you wrote and proposes the kind of work. The microphone next to it lets you say it instead of typing.',
            x: 90.4,
            y: 55.1,
          },
          {
            title: 'New work or an update',
            text: 'Choose “Update something that exists” when a piece already exists and only something on it changes. An update asks for the original and what changes.',
            x: 84.9,
            y: 70.3,
          },
          {
            title: 'Or pick the closest form',
            text: 'Sell sheets, ads, packaging, events, decks, video and more. Each has its own short form. Several pieces for one idea? Pick Campaign: the strategy is asked once, then each piece gets its own short form.',
            x: 58.5,
            y: 88.9,
          },
        ],
        note: 'Not sure which type fits? Describe it and let the app suggest one. You can change the type later without losing your answers.',
      },
      {
        title: 'Details: when and who',
        lead: 'The form fills itself where it can and tells you what is still missing.',
        shot: shot(formDetailsWhenImg, 'The Details screen: dates and contact'),
        points: [
          {
            title: 'Fill it faster: talk or type',
            text: 'Say it in one sentence, e.g. “For Friday, December 12, for the trade show, La Costeña.” The assistant fills the fields and asks only for what is missing. Every field stays editable.',
            x: 34.6,
            y: 43.8,
          },
          {
            title: 'Dates suggested from real projects',
            text: 'First draft and final files are suggested from how long similar work took on the team’s board. Change them if you need other dates.',
            x: 34.6,
            y: 76.1,
          },
          {
            title: 'Required questions',
            text: 'The list on the right shows what is still open. Select a name to jump to that question.',
            x: 84,
            y: 43,
          },
          {
            title: 'Timing',
            text: 'Counts Texas working days until your first deadline. Under 5 working days the request is urgent, and the PM or creative manager approves it before the team starts.',
            x: 84,
            y: 76.7,
          },
          {
            title: 'Draft saved',
            text: 'The draft saves on its own. You can leave and pick it up later from My requests → Drafts.',
            x: 85.5,
            y: 23.1,
          },
        ],
      },
      {
        title: 'Details: the brief',
        lead: 'First the questions every request needs, then the ones for this kind of work.',
        shot: shot(formDetailsBriefImg, 'The Details screen: the basics of the brief'),
        points: [
          {
            title: 'Title and brand',
            text: 'A short title the team will recognise, and one or more brands.',
            x: 34.6,
            y: 42.4,
          },
          {
            title: 'Products and SKUs',
            text: 'Pick the brand first: its products come from Brandfolder. Not there yet? Type the name and add it as a new product.',
            x: 34.6,
            y: 60.6,
          },
          {
            title: 'Language, objective, audience, key message',
            text: 'Answers marked “AI suggestion” were filled in for you. Check them and change what is not right.',
            x: 16.9,
            y: 75.9,
          },
          {
            title: 'Questions for this kind of work',
            text: 'Further down: a sell sheet asks format, size and spec data; a video asks length and cutdowns. Files and links you add go straight into the project’s folder.',
          },
          {
            title: 'Continue to check and send',
            text: 'The bar at the bottom shows how many required questions are left, and takes you to the last screen.',
            x: 85.6,
            y: 94.6,
          },
        ],
      },
      {
        title: 'Check and send',
        lead: 'Exactly what the creative team will get, section by section.',
        shot: shot(formCheckImg, 'The Check and send screen'),
        points: [
          {
            title: 'What this request is',
            text: 'A plain summary in one paragraph. If it reads wrong, something in the details is wrong.',
            x: 34.6,
            y: 42.2,
          },
          {
            title: 'A few questions from the project manager',
            text: 'The questions the PM would ask anyway. Answering now saves a round of back and forth; “Not sure yet” is a fine answer where it is offered.',
            x: 34.6,
            y: 71.1,
          },
          {
            title: 'What is still open',
            text: 'Required questions left, and answers that were filled in for you and need your confirmation.',
            x: 84,
            y: 42.9,
          },
          {
            title: 'What happens next',
            text: 'Says who approves, if anyone, and what is set up when you send.',
            x: 84,
            y: 80,
          },
          {
            title: 'Send request',
            text: 'Turns dark when everything required is answered. “Back to details” takes you back to edit. With an account there is no code to type: it sends straight away.',
            x: 90.1,
            y: 94.6,
          },
        ],
      },
      {
        title: 'Request sent',
        lead: 'This screen confirms the creative team has your brief.',
        shot: shot(requestSentImg, 'The Request sent screen'),
        tryIt: { label: 'Open My requests', href: '/requests' },
        points: [
          {
            title: 'Request sent',
            text: 'You are done. An email with the links follows.',
            x: 28.5,
            y: 35.5,
          },
          {
            title: 'What happens now',
            text: 'The app sets up the project on its own: a project number, a Monday item, a Drive folder with the brief and your files, and a Slack channel for the creative team. You don’t need to do anything.',
            x: 13.6,
            y: 75.7,
          },
          {
            title: 'My requests',
            text: 'Follow the request from there. “Start another request” opens a new one right away.',
            x: 31.2,
            y: 56.4,
          },
        ],
        note: 'Urgent request? It waits for approval first. You see “Waiting for approval” in My requests until the PM or creative manager decides.',
      },
    ],
    done: {
      text: 'That is the whole path. The best way to learn it is to send a real one.',
      label: 'Start a request',
      href: '/requests/new',
    },
  },
  {
    slug: 'find-your-way',
    audience: 'employee',
    title: 'Find your way around',
    lead: 'The first screen after signing in, the menu, and where to get help.',
    minutes: 2,
    tone: 'sky',
    icon: 'compass',
    steps: [
      {
        title: 'Home',
        lead: 'The first screen after you sign in.',
        shot: shot(homeImg, 'The Home screen'),
        tryIt: { label: 'Open Home', href: '/' },
        points: [
          {
            title: 'Your numbers',
            text: 'How many requests are with the creative team, still drafts, or closed. Select a tile to see those requests.',
            x: 77.4,
            y: 26.7,
          },
          {
            title: 'New request',
            text: 'Starts the form. The same button is at the top of the menu on every page.',
            x: 31.5,
            y: 68,
          },
          {
            title: 'Not sure where to start?',
            text: 'Say it in your own words. It opens the right form, finds a request (“Where’s my sell sheet?”), or answers in a chat.',
            x: 70.8,
            y: 74.1,
          },
          {
            title: 'Search and notifications',
            text: 'Search your requests by name. The bell shows what changed: an approval, a status from the team, a request that needs you.',
            x: 83.9,
            y: 5,
          },
          {
            title: 'Feedback button',
            text: 'The round blue button at the bottom right. Send a problem or an idea about the app, with a screenshot or a short video.',
            x: 96.9,
            y: 95.1,
          },
        ],
      },
      {
        title: 'The menu',
        lead: 'Everything is one click away on the left.',
        shot: shot(homeImg, 'The menu on the left of every page'),
        points: [
          {
            title: 'Chat',
            text: 'Describe what you need and let the assistant fill the form with you. Earlier chats are kept.',
            x: 6.2,
            y: 38.6,
          },
          {
            title: 'My requests',
            text: 'Drafts and everything you’ve sent, as a list, a calendar or a Gantt.',
            x: 8,
            y: 43.4,
          },
          {
            title: 'Public links',
            text: 'A link for someone without an account, so they can send a request too. “New public link” at the bottom is a shortcut.',
            x: 7.7,
            y: 48.4,
          },
          {
            title: 'To approve',
            text: 'Urgent requests that wait for a decision. The number shows how many are waiting. Everyone can see them; the PM or creative manager decides.',
            x: 7.7,
            y: 53.2,
          },
          {
            title: 'Your account',
            text: 'Select your name for Help, your notification settings, and to sign out.',
            x: 6.7,
            y: 94.7,
          },
        ],
        note: 'On a phone or a narrow window the menu moves into the round account button at the top right.',
      },
      {
        title: 'Signing in',
        lead: 'You sign in with your company email.',
        shot: shot(signInImg, 'The sign-in page'),
        points: [
          {
            title: 'Email and password',
            text: 'Your work email on one of the company’s domains.',
            x: 50,
            y: 41.7,
          },
          {
            title: 'Forgot password?',
            text: 'Sends a reset link to your email.',
            x: 42,
            y: 58.9,
          },
          {
            title: 'Create an account',
            text: 'For a colleague who is new: only work emails are accepted, and the account opens after the email is confirmed.',
            x: 52.8,
            y: 79.9,
          },
        ],
      },
    ],
    done: {
      text: 'You know where everything is. Next: send your first request.',
      label: 'Guide: Send a request',
      href: '/help/send-a-request',
    },
  },
  {
    slug: 'follow-your-requests',
    audience: 'employee',
    title: 'Follow your requests',
    lead: 'Find a draft, check a status, see what is due and open everything about one request.',
    minutes: 3,
    tone: 'white',
    icon: 'list',
    steps: [
      {
        title: 'My requests',
        lead: 'Drafts and everything you’ve sent, newest first.',
        shot: shot(myRequestsImg, 'The My requests screen, as a list'),
        tryIt: { label: 'Open My requests', href: '/requests' },
        points: [
          {
            title: 'In progress, Drafts, Closed',
            text: 'Select a block to see only those requests. Drafts are the ones you started and haven’t sent: open one to pick up where you left off.',
            x: 60.4,
            y: 35.8,
          },
          {
            title: 'Status',
            text: 'Straight from the team’s Monday board: Not Started, Working on it, For Feedback, Done. “Waiting for approval” shows on urgent requests until an approver decides.',
            x: 83.3,
            y: 78.4,
          },
          {
            title: 'Search and filters',
            text: 'Search by title or brand. Filters narrow the list by type, brand, reporter or when final files are due.',
            x: 86,
            y: 19.2,
          },
          {
            title: 'List, Calendar, Gantt',
            text: 'Three ways to look at the same requests.',
            x: 87.1,
            y: 56.8,
          },
          {
            title: 'Open a request',
            text: 'Select a row to open everything about that request.',
            x: 94.6,
            y: 71.2,
          },
        ],
      },
      {
        title: 'Calendar',
        lead: 'The same requests on the days their first drafts and final files are due.',
        shot: shot(calendarImg, 'My requests as a calendar'),
        tryIt: { label: 'Open the calendar', href: '/requests?view=calendar' },
        points: [
          {
            title: 'Calendar',
            text: 'Switch here. The view is remembered while you move between months.',
            x: 86.5,
            y: 56.8,
          },
          {
            title: 'Month by month',
            text: 'Move between months with the arrows.',
            x: 23.2,
            y: 67.3,
          },
          {
            title: 'Colour = status',
            text: 'Draft, sent, in progress, waiting for approval, needs you, not approved.',
            x: 76.4,
            y: 67.3,
          },
        ],
      },
      {
        title: 'Gantt',
        lead: 'Each request as a bar, from the day it was sent to its final files.',
        shot: shot(ganttImg, 'My requests as a Gantt chart'),
        tryIt: { label: 'Open the Gantt', href: '/requests?view=gantt' },
        points: [
          {
            title: 'Gantt',
            text: 'Switch here.',
            x: 93.8,
            y: 56.8,
          },
          {
            title: 'Spot overlaps',
            text: 'See what runs at the same time, and what ends in the same week.',
            x: 68,
            y: 86.2,
          },
          {
            title: 'Status on the bar',
            text: 'Done, Working on it, For Feedback, Not Started. The date at the end of the bar is when final files are due.',
            x: 47.2,
            y: 86.2,
          },
        ],
      },
      {
        title: 'A request’s page',
        lead: 'Everything about one request.',
        shot: shot(requestPageImg, 'The page of one request'),
        points: [
          {
            title: 'Number and status',
            text: 'The project number and the status from the board. If the team renamed it on Monday, the new name shows here.',
            x: 26.7,
            y: 29.1,
          },
          {
            title: 'At a glance',
            text: 'First draft, final files and the day it was sent.',
            x: 44.4,
            y: 57.8,
          },
          {
            title: 'Where it’s kept',
            text: 'Links to the Monday item, the Drive folder with the brief and files, and the Slack channel. “Being set up” means the link appears in a moment.',
            x: 44.4,
            y: 85.6,
          },
          {
            title: 'Ask about this request',
            text: 'Ask where it is, who has it, what the brief says or which files are there. Name the piece or the version when you ask for an update.',
            x: 83.7,
            y: 28.4,
          },
          {
            title: 'Start another request',
            text: 'Opens a new request with the same details: handy for the next piece of the same job, or to send again with later dates.',
            x: 27.6,
            y: 34.6,
          },
        ],
      },
    ],
    done: {
      text: 'Now you can find anything you’ve sent or started.',
      label: 'Open My requests',
      href: '/requests',
    },
  },
  {
    slug: 'chat',
    audience: 'employee',
    title: 'Work with Chat',
    lead: 'Start in your own words, and ask about a request that is already with the team.',
    minutes: 2,
    tone: 'pine',
    icon: 'chat',
    steps: [
      {
        title: 'Start in your own words',
        lead: 'Tell the assistant what you need. It asks only for what is missing and fills in the form for you.',
        shot: shot(chatImg, 'The Chat screen'),
        tryIt: { label: 'Open Chat', href: '/chat' },
        points: [
          {
            title: 'Describe what you need',
            text: 'Type it, or use the microphone and say it. One or two sentences are enough to start.',
            x: 62,
            y: 87.1,
          },
          {
            title: 'Suggestions',
            text: 'Ready starts like “Update a sell sheet” or “Trade show banner”. One click and the chat begins.',
            x: 70.3,
            y: 56.4,
          },
          {
            title: 'Earlier chats',
            text: 'Kept on the left, one per project. “+ New” starts a fresh one.',
            x: 31.1,
            y: 20,
          },
          {
            title: 'Prefer a form?',
            text: '“Pick the type” takes you to the form instead. Chat and form fill the same request.',
            x: 88.5,
            y: 93.3,
          },
        ],
        note: 'Creative Hub can get things wrong. You check every answer on “Check and send” before anything goes to the team.',
      },
      {
        title: 'Ask about a request',
        lead: 'Every request has its own small chat for questions about that project.',
        shot: shot(requestPageImg, 'The page of one request, with its chat on the right'),
        tryIt: { label: 'Open My requests', href: '/requests' },
        points: [
          {
            title: 'Find the request',
            text: 'In My requests, search for the project title and open it.',
            x: 8,
            y: 43.4,
          },
          {
            title: 'Ask about this request',
            text: 'Try “Where is it now?”, “When is the first draft due?” or “Which files are there?”.',
            x: 83.7,
            y: 28.4,
          },
          {
            title: 'Ask with context',
            text: 'Name the deliverable or the version when you ask for an update or a change, e.g. “the Spanish version of the sell sheet”.',
          },
        ],
      },
    ],
    done: {
      text: 'Try it: describe something you need and watch the form fill.',
      label: 'Open Chat',
      href: '/chat',
    },
  },
  {
    slug: 'public-links',
    audience: 'employee',
    title: 'Share a public link',
    lead: 'Let someone without an account send a request: a retailer, a printer, an agency, another team.',
    minutes: 2,
    tone: 'plum',
    icon: 'link',
    steps: [
      {
        title: 'Make a link and share it',
        lead: 'Open Public links in the menu, or use “New public link” at the bottom of it. A reporter is someone outside Creative Hub.',
        shot: shot(publicLinksImg, 'The Public links screen'),
        tryIt: { label: 'Open Public links', href: '/links' },
        points: [
          {
            title: 'Who it is for',
            text: 'The reporter’s name and email, and their company if you like. They get an email when their request is sent, when a draft is ready and when it’s delivered.',
            x: 58.6,
            y: 45.3,
          },
          {
            title: 'What it’s for',
            text: 'Optional: a name you’ll recognise the link by later, e.g. “H-E-B team” or “Pizza Expo agency”.',
            x: 53.3,
            y: 55.3,
          },
          {
            title: 'Create link',
            text: 'Makes the link. Each person or company gets their own, so you can tell who sent what.',
            x: 90.3,
            y: 55.3,
          },
          {
            title: 'Copy',
            text: 'Copy the link and send it by email or chat. The person confirms their work email once, then fills the same forms you do.',
            x: 91.6,
            y: 81.9,
          },
          {
            title: 'Requests come to you',
            text: 'Started, sent and not sent yet are counted on the link. What comes in shows here and in My requests, with the sender’s name.',
            x: 34.7,
            y: 93.3,
          },
          {
            title: 'Turn it off any time',
            text: 'A link that is off stops opening the forms. Turn it on again whenever you need it.',
            x: 92.1,
            y: 69.3,
          },
        ],
        note: 'A guest can only see the requests they sent themselves. They never see yours or anyone else’s.',
      },
    ],
    done: {
      text: 'Make one for the next person who asks “where do I send this?”.',
      label: 'New public link',
      href: '/links?new=1',
    },
  },
];

const EMPLOYEE_QUIZ: HelpQuestion[] = [
  {
    question:
      'You need a banner and the first draft is due in 3 working days. What happens when you send?',
    options: [
      'It goes straight to the creative team',
      'It waits for the PM or creative manager to approve it first',
      'It can’t be sent',
    ],
    answer: 1,
    why: 'Under 5 Texas working days a request is urgent. It waits on “To approve”, and you see “Waiting for approval” until someone decides.',
  },
  {
    question: 'You started a request yesterday and closed the tab. Where is it?',
    options: ['It is gone', 'In Chat', 'In My requests, under Drafts'],
    answer: 2,
    why: 'Drafts save on their own. Open My requests, select Drafts and open the row.',
  },
  {
    question: 'A printer who has no account needs to send a request. What do you do?',
    options: [
      'Create a public link and send it to them',
      'Give them your password',
      'Fill the request in for them, there is no other way',
    ],
    answer: 0,
    why: 'Public links exist for this. They confirm their work email once and fill the same forms; what they send shows up for you too.',
  },
  {
    question: 'What does the app set up when a request is sent?',
    options: [
      'Only an email to the team',
      'A project number, a Monday item, a Drive folder, a Slack channel and an email to you',
      'Nothing until someone on the team opens it',
    ],
    answer: 1,
    why: 'One click, and the team has everything in the tools they already use. Nothing is copied by hand.',
  },
  {
    question: 'You want to know who has your project and what is due next. Where do you look?',
    options: [
      'Open the request and read its status, or ask in “Ask about this request”',
      'Send a new request asking for the status',
      'Notification settings',
    ],
    answer: 0,
    why: 'The request’s page shows the status from the board, the dates and the links, and its chat answers questions about that project.',
  },
];

const EMPLOYEE_FAQS: HelpFaq[] = [
  {
    question: 'How do I check the progress of a project?',
    answer:
      'Open the request from My requests and look at Status, the dates and the links. If you need more, ask in “Ask about this request”.',
  },
  {
    question: 'Where is the latest version of the piece?',
    answer:
      'Open the Drive folder linked on the request, under “Where it’s kept”. Check the version name or date before you leave feedback.',
  },
  {
    question: 'How do I add references or clarify the brief after sending?',
    answer:
      'Share the link or file on the original request, in its Slack channel or Monday item. Say which deliverable it applies to and whether it replaces an earlier reference.',
  },
  {
    question: 'I need to change the date, the scope or the priority.',
    answer:
      'Use the same request, not a new one. Explain what changes, why, and when you need it, and ask the team to confirm on that project.',
  },
  {
    question: 'My request was not approved. Now what?',
    answer:
      'You get the reason by email and as a notification. The request moves to Closed; open it and use “Start another request” to send it again, for example with later dates.',
  },
  {
    question: 'What counts as a working day?',
    answer:
      'Texas working days: Monday to Friday, without US holidays. The form shows the count before you send, so there are no surprises.',
  },
  {
    question: 'I can’t find my project.',
    answer:
      'Search by title or brand in My requests, and look under Closed too. Still nothing? Send the title, the brand and any link or number you have with the round blue Feedback button, and the team will find it.',
  },
  {
    question: 'Something in the app is broken or confusing.',
    answer:
      'Use the round blue Feedback button at the bottom right. Say what you were doing and attach a screenshot if it helps.',
  },
];

const EMPLOYEE_VIDEOS: HelpVideo[] = [
  {
    title: 'Open New request',
    text: 'Open the menu and choose the request type.',
    url: 'https://www.loom.com/share/485b7a0365ab478b8e6facd6aeaaaf86?t=43',
  },
  {
    title: 'Complete Details',
    text: 'Fill in the fields by hand or with help from the assistant.',
    url: 'https://www.loom.com/share/032f10345b1541d4b1512c3f1d1602ed',
  },
  {
    title: 'Review and send',
    text: 'Read the final brief and send it from Check and send.',
    url: 'https://www.loom.com/share/032f10345b1541d4b1512c3f1d1602ed?t=175',
  },
  {
    title: 'Resume a draft',
    text: 'Where an idea is saved, and how to pick it up from Drafts.',
    url: 'https://www.loom.com/share/647c68e4d60a47fbba411c5ca284e18c?t=43',
  },
  {
    title: 'Open a request',
    text: 'Open In progress and select a request to check its status and brief.',
    url: 'https://www.loom.com/share/647c68e4d60a47fbba411c5ca284e18c?t=13',
  },
  {
    title: 'Questions in Chat',
    text: 'Where to open a request’s chat.',
    url: 'https://www.loom.com/share/647c68e4d60a47fbba411c5ca284e18c?t=33',
  },
];

const PRACTICE_FIELDS = [
  'Goal and audience',
  'Deliverables and references',
  'Dates',
  'Point of contact',
];

const PRACTICE_SCENARIOS: HelpScenario[] = [
  {
    name: 'Christmas Instagram post',
    setup: 'La Costeña needs a Christmas post for Instagram.',
    values: [
      'Wish La Costeña’s Instagram community happy holidays.',
      'One Spanish-language feed asset. Attach the brand guide and a previous post for reference.',
      'Draft December 18, final delivery December 22, and publication December 25.',
      'Social media lead.',
    ],
  },
  {
    name: 'Sell sheet',
    setup: 'Sales needs an updated La Costeña sell sheet for a retail buyer.',
    values: [
      'Update the La Costeña product lineup for a retail buyer.',
      'One US Letter PDF sell sheet. Attach the SKU list, the previous sell sheet, and source images.',
      'First draft May 12. Final delivery May 19.',
      'Sales lead.',
    ],
  },
  {
    name: 'E-commerce images',
    setup: 'A retailer needs new thumbnails for an existing Jumex product listing.',
    values: [
      'Refresh the Jumex attribute thumbnails on an existing product listing.',
      'Three thumbnails that meet the retailer’s specs. Attach the listing link and the ASIN list.',
      'First draft May 12. Final delivery May 19.',
      'E-commerce lead.',
    ],
  },
  {
    name: 'Event materials',
    setup: 'A trade show needs a booth banner and a handout for La Costeña.',
    values: [
      'Prepare La Costeña materials for the booth and the trade show attendees.',
      'One retractable banner and a two-sided handout. Attach dimensions, quantities, and printer specs.',
      'First draft May 12. Print-ready May 19, ship by May 22, and event May 27.',
      'Events lead.',
    ],
  },
];

// ───────────────────────────── Approvers ─────────────────────────────

const APPROVER_GUIDES: HelpGuide[] = [
  {
    slug: 'approve-urgent-requests',
    audience: 'approver',
    title: 'Approve urgent requests',
    lead: 'You are on the approvers list: requests due in under 5 working days wait for your decision before the creative team starts.',
    minutes: 2,
    tone: 'peach',
    icon: 'check',
    steps: [
      {
        title: 'See what waits',
        lead: 'Open “To approve” in the menu. The number next to it shows how many requests are waiting.',
        shot: shot(toApproveImg, 'The To approve screen with one request waiting'),
        tryIt: { label: 'Open To approve', href: '/approvals' },
        points: [
          {
            title: 'What waits',
            text: 'The type, the brand, who sent it and when, with the dates for the first draft and the final files.',
            x: 14.1,
            y: 41.1,
          },
          {
            title: 'Working days left',
            text: 'How many Texas working days are left until the first deadline. This is why the request is here.',
            x: 89.6,
            y: 36.4,
          },
          {
            title: 'Read the brief',
            text: 'The whole brief opens in place, so you can decide without leaving the page.',
            x: 8.7,
            y: 68,
          },
          {
            title: 'Approve',
            text: 'The team starts: the project is set up like any other request.',
            x: 9.4,
            y: 83.9,
          },
          {
            title: 'Don’t approve',
            text: 'Asks for a short reason. The requester gets it.',
            x: 22.4,
            y: 83.9,
          },
        ],
        note: 'Approvers get an email when an urgent request comes in, with a link to this page.',
      },
      {
        title: 'Approve or don’t approve',
        lead: 'Both answers reach the requester right away.',
        points: [],
        lanes: [
          {
            tag: 'Approve',
            title: 'The team starts',
            text: 'The project is set up like any request: number, Monday item, Drive folder, Slack channel. The requester is told it was approved.',
            tone: 'sky',
          },
          {
            tag: 'Don’t approve',
            title: 'With a reason',
            text: 'A short reason is required and the requester gets it. The request moves to Closed; the requester can start another one from it, for example with later dates.',
            tone: 'peach',
          },
        ],
        note: 'There is no undo on this page. If you approved by mistake, tell the creative team on the project’s Slack channel.',
      },
    ],
    done: {
      text: 'That is all there is to approving. Check if anything waits for you now.',
      label: 'Open To approve',
      href: '/approvals',
    },
  },
];

const APPROVER_QUIZ: HelpQuestion[] = [
  {
    question: 'You decide not to approve a request. What does the app need from you?',
    options: ['Nothing', 'A short reason, which the requester gets', 'A new deadline'],
    answer: 1,
    why: 'The reason is required and is sent to the requester, so they know what to change before sending again.',
  },
];

const APPROVER_VIDEOS: HelpVideo[] = [
  {
    title: 'Review approvals',
    text: 'Where requests that need approval appear.',
    url: 'https://www.loom.com/share/647c68e4d60a47fbba411c5ca284e18c?t=145',
  },
];

// ───────────────────────────── Admins ─────────────────────────────

const ADMIN_GUIDES: HelpGuide[] = [
  {
    slug: 'admin-overview',
    audience: 'admin',
    title: 'What an admin sees more',
    lead: 'The same app as everyone, with a few more places for running it.',
    minutes: 1,
    tone: 'sky',
    icon: 'shield',
    steps: [
      {
        title: 'The admin’s extra places',
        lead: 'You do everything an employee does, plus this.',
        shot: shot(adminHomeImg, 'Home, as an admin sees it'),
        points: [
          {
            title: 'Approvers in the menu',
            text: 'Opens People: the people lists of the team, the accounts and their roles.',
            x: 7.5,
            y: 58.1,
          },
          {
            title: 'Sync with Monday',
            text: 'Reads the team’s board right now, without waiting for the background run. Use it when a status looks out of date.',
            x: 87.4,
            y: 5,
          },
          {
            title: 'In the account menu',
            text: 'Select your name: People, Email domains, Merch items, Feedback and Project feedback are there.',
            x: 6.7,
            y: 94.7,
          },
          {
            title: 'No waiting on your own urgent work',
            text: 'An admin’s own urgent request goes straight to the creative team, without the approval step.',
            x: 8.5,
            y: 23.1,
          },
        ],
        note: 'Admins see every project, not only their own.',
      },
    ],
    done: {
      text: 'Next: the people lists.',
      label: 'Guide: People',
      href: '/help/admin-people',
    },
  },
  {
    slug: 'admin-people',
    audience: 'admin',
    title: 'People and outside approvals',
    lead: 'Who a request can name, and who is brought in from finance and legal.',
    minutes: 2,
    tone: 'white',
    icon: 'users',
    steps: [
      {
        title: 'People',
        lead: 'The people a request can name as the person involved.',
        shot: shot(adminPeopleImg, 'The People page'),
        tryIt: { label: 'Open People', href: '/people' },
        points: [
          {
            title: 'Add someone',
            text: 'Name, email and an optional role, e.g. Brand manager. Then Add.',
            x: 55.3,
            y: 39.3,
          },
          {
            title: 'Import from Monday',
            text: 'The people of the team’s Monday account join the list in one click.',
            x: 90.3,
            y: 50.3,
          },
          {
            title: 'Search',
            text: 'By name, role or email.',
            x: 31,
            y: 50.3,
          },
          {
            title: 'Edit or remove',
            text: 'Removing someone keeps their name on the requests that already have it.',
            x: 91,
            y: 65.2,
          },
        ],
      },
      {
        title: 'Finance, legal and email approval',
        lead: 'Further down the same page: who a project brings in from outside the creative team.',
        shot: shot(adminOutsideImg, 'Finance, legal and email approval on the People page'),
        tryIt: { label: 'Open People', href: '/people' },
        points: [
          {
            title: 'Finance',
            text: 'Approves the budget of a complex project.',
            x: 65.3,
            y: 26.5,
          },
          {
            title: 'Legal',
            text: 'Reviews claims and compliance on a complex project.',
            x: 65.3,
            y: 42.9,
          },
          {
            title: 'Packaging legal',
            text: 'Gets every packaging project for legal review.',
            x: 65.3,
            y: 57.1,
          },
          {
            title: 'Email approval',
            text: 'Who approves emails to outside contacts when a project has no owner. Emails in order, separated by commas.',
            x: 65.3,
            y: 77.1,
          },
          {
            title: 'Save',
            text: 'Their name goes on their task, and they hear by email when a project needs them.',
            x: 92.4,
            y: 88.1,
          },
        ],
      },
    ],
    done: {
      text: 'Next: accounts and roles.',
      label: 'Guide: Accounts and roles',
      href: '/help/admin-accounts',
    },
  },
  {
    slug: 'admin-accounts',
    audience: 'admin',
    title: 'Accounts and roles',
    lead: 'Every account, and whether it is an employee or an admin.',
    minutes: 1,
    tone: 'peach',
    icon: 'key',
    steps: [
      {
        title: 'Accounts and roles',
        lead: 'At the bottom of the People page.',
        shot: shot(adminAccountsImg, 'Accounts and roles, and Reporters, on the People page'),
        tryIt: { label: 'Open People', href: '/people' },
        points: [
          {
            title: 'Change a role',
            text: 'Employee ↔ Admin from the list. It applies the next time that person opens a page.',
            x: 92.2,
            y: 30.9,
          },
          {
            title: 'Someone stays admin',
            text: 'Your own role is locked here, and the last admin can’t be taken away, so the app is never left without one.',
            x: 92.2,
            y: 43.8,
          },
          {
            title: 'What a role means',
            text: 'Admins see every project and manage People, Merch items and feedback. Employees see their own work.',
            x: 24.3,
            y: 17,
          },
          {
            title: 'Reporters',
            text: 'People outside who sent through a public link, and the link they used. They have no account.',
            x: 7,
            y: 70.5,
          },
        ],
      },
    ],
    done: {
      text: 'Next: who may sign up at all.',
      label: 'Guide: Email domains',
      href: '/help/admin-email-domains',
    },
  },
  {
    slug: 'admin-email-domains',
    audience: 'admin',
    title: 'Email domains',
    lead: 'Who may create an account or get an access key.',
    minutes: 1,
    tone: 'pine',
    icon: 'at',
    steps: [
      {
        title: 'Email domains',
        lead: 'In the account menu. Only people with an email on these domains can create an account, or get the access key for the pages that work without one.',
        shot: shot(adminDomainsImg, 'The Email domains page'),
        tryIt: { label: 'Open Email domains', href: '/domains' },
        points: [
          {
            title: 'Add a domain',
            text: 'Type it without the @, e.g. vilore.com, then Add.',
            x: 55.1,
            y: 43.9,
          },
          {
            title: 'Remove a domain',
            text: 'Select the × on it. New accounts and keys on that domain stop. People who already have an account keep signing in.',
            x: 46,
            y: 50.6,
          },
          {
            title: 'Save',
            text: 'Nothing changes until you save. The page shows who changed the list last, and when.',
            x: 79.3,
            y: 59.2,
          },
        ],
        note: 'A guest on a domain that is not listed is told so right away, before any key is sent.',
      },
    ],
    done: {
      text: 'Next: what a Merch request can pick.',
      label: 'Guide: Merch items',
      href: '/help/admin-merch-items',
    },
  },
  {
    slug: 'admin-merch-items',
    audience: 'admin',
    title: 'Merch items',
    lead: 'The items a Merch request can pick, their print methods and the size question.',
    minutes: 1,
    tone: 'plum',
    icon: 'shirt',
    steps: [
      {
        title: 'Merch items',
        lead: 'In the account menu. Items are kept by group: apparel, drinkware and more.',
        shot: shot(adminMerchImg, 'The Merch items page'),
        tryIt: { label: 'Open Merch items', href: '/merch' },
        points: [
          {
            title: 'Group',
            text: 'The name of the group, as the form shows it.',
            x: 33,
            y: 37.3,
          },
          {
            title: 'Item',
            text: 'What a requester picks, e.g. T-shirt.',
            x: 31.3,
            y: 46.8,
          },
          {
            title: 'Print methods',
            text: 'The ones this item allows, separated by commas.',
            x: 60.3,
            y: 46.8,
          },
          {
            title: 'Size question',
            text: '“Sizes and fit” for clothing, or “Dimensions” for everything else.',
            x: 85.8,
            y: 46.8,
          },
          {
            title: 'Add or remove an item',
            text: '“Add an item” at the end of a group; the bin removes one.',
            x: 25.7,
            y: 88.9,
          },
        ],
        note: 'Changes show on the form and in the chat right away. Requests already sent keep the list they were sent with.',
      },
    ],
    done: {
      text: 'Last one: what people tell the team.',
      label: 'Guide: Feedback',
      href: '/help/admin-feedback',
    },
  },
  {
    slug: 'admin-feedback',
    audience: 'admin',
    title: 'Feedback and project feedback',
    lead: 'What people tell the team about the app and about their projects.',
    minutes: 1,
    tone: 'white',
    icon: 'star',
    steps: [
      {
        title: 'Project feedback',
        lead: 'In the account menu. What requesters answered when their project was delivered.',
        shot: shot(adminProjectFeedbackImg, 'The Project feedback page'),
        tryIt: { label: 'Open Project feedback', href: '/project-feedback' },
        points: [
          {
            title: 'Three short questions',
            text: 'Sent once per project, when it is marked delivered on the team’s board.',
            x: 40.7,
            y: 23.9,
          },
          {
            title: 'The answers',
            text: 'Listed here, and also on each project’s Monday item.',
            x: 49.2,
            y: 52.7,
          },
        ],
        note: 'If the survey is switched off, the page says so at the top and nothing is sent.',
      },
      {
        title: 'Feedback about the app',
        lead: 'Also in the account menu: everything sent from the round blue Feedback button.',
        tryIt: { label: 'Open Feedback', href: '/feedback' },
        points: [
          {
            title: 'What you get',
            text: 'The message, who sent it, and the page it came from.',
          },
          {
            title: 'Screenshots and video',
            text: 'Whatever the person attached opens from the list.',
          },
          {
            title: 'Work through it',
            text: 'Mark an entry when it is handled, so the list shows what is still open.',
          },
        ],
      },
    ],
    done: {
      text: 'That is everything an admin runs.',
      label: 'Back to Help',
      href: '/help',
    },
  },
];

const ADMIN_QUIZ: HelpQuestion[] = [
  {
    question:
      'You remove an email domain from the list. What happens to people who already have an account on it?',
    options: [
      'Their accounts are deleted',
      'They keep signing in; only new accounts and access keys stop',
      'They are signed out and locked',
    ],
    answer: 1,
    why: 'Removing a domain only closes the door for new people. Existing accounts are untouched.',
  },
  {
    question: 'You remove someone from People. What happens to requests that name them?',
    options: [
      'Their name stays on those requests',
      'The requests are archived',
      'The field is emptied',
    ],
    answer: 0,
    why: 'Past requests keep the name, so the history stays readable.',
  },
  {
    question: 'An admin sends a request due in 2 working days. Does it wait for approval?',
    options: ['Yes, like everyone’s', 'No, it goes straight to the creative team'],
    answer: 1,
    why: 'An admin’s own urgent request skips the approval step.',
  },
];

// ───────────────────────────── Guests ─────────────────────────────

/** `{base}` is the guest's own link (`/l/<token>`), filled in by `guestHelp`. */
const GUEST_GUIDES: HelpGuide[] = [
  {
    slug: 'send-a-request',
    audience: 'guest',
    title: 'Send a request',
    lead: 'Pick a form or describe the work, fill the details, check and send. No account needed.',
    minutes: 4,
    tone: 'peach',
    icon: 'send',
    steps: [
      {
        title: 'Pick the closest form',
        lead: 'Each kind of work has its own short form, so you answer only what that work needs.',
        shot: shot(guestPickFormImg, 'Pick the closest form'),
        tryIt: { label: 'Open the forms', href: '{base}/forms' },
        points: [
          {
            title: 'The kinds of work',
            text: 'Sell sheets, ads, packaging, events, decks, video, and under “More types” social, POS, e-commerce, photo, merch, email, print, brand and web.',
            x: 58.5,
            y: 43,
          },
          {
            title: 'New work or Update',
            text: 'Choose Update when a piece already exists and only something on it changes.',
            x: 90.1,
            y: 24.3,
          },
          {
            title: 'Campaign',
            text: 'Several pieces, one idea: the strategy is asked once, then each piece gets its own short form.',
            x: 58.5,
            y: 76,
          },
          {
            title: 'The menu',
            text: '“Pick a form” and “Describe it” are two ways to start. “Your requests” shows what you’ve sent.',
            x: 8.5,
            y: 36.1,
          },
        ],
      },
      {
        title: 'Or describe it',
        lead: 'For work no form covers, a sentence or two is enough.',
        shot: shot(guestDescribeImg, 'Describe what you need'),
        tryIt: { label: 'Open Describe it', href: '{base}/ai' },
        points: [
          {
            title: 'Tell us what you need',
            text: 'What gets made, for whom, where it will be used and anything you already know.',
            x: 50,
            y: 40,
          },
          {
            title: 'Build my form',
            text: 'Turns your description into a form with the questions this piece needs. Your description stays next to it.',
            x: 90.7,
            y: 56.7,
          },
          {
            title: 'Start from an example',
            text: 'One click fills a ready example you can change.',
            x: 58.5,
            y: 75,
          },
        ],
      },
      {
        title: 'Details: when and who',
        lead: 'The form fills itself where it can, and says what is still missing.',
        shot: shot(guestDetailsWhenImg, 'The Details screen: dates and contact'),
        points: [
          {
            title: 'Talk or type',
            text: 'Say it in one sentence, e.g. “For Friday, December 12, for the trade show, La Costeña.” The assistant fills the fields and asks only for what is missing.',
            x: 46.4,
            y: 43.8,
          },
          {
            title: 'Suggested dates',
            text: 'First draft and final files are suggested from how long similar work took. Change them if you need other dates.',
            x: 46.4,
            y: 76.1,
          },
          {
            title: 'Required questions',
            text: 'Listed on the right. Select one to jump to it. The draft saves on its own.',
            x: 85.8,
            y: 43,
          },
          {
            title: 'Timing',
            text: 'Counted in Texas working days. Under 5 working days, the request needs an approval before the team starts.',
            x: 85.8,
            y: 76.7,
          },
        ],
      },
      {
        title: 'Details: the brief',
        lead: 'The questions every request needs, then the ones for this kind of work.',
        shot: shot(guestDetailsBriefImg, 'The Details screen: the basics of the brief'),
        points: [
          {
            title: 'Title and brand',
            text: 'A short title the team will recognise, and the brand.',
            x: 46.4,
            y: 42.4,
          },
          {
            title: 'Products and SKUs',
            text: 'Pick the brand first to see its products. Not there? Type the name and add it.',
            x: 46.4,
            y: 60.6,
          },
          {
            title: 'When you send',
            text: 'What is made for the team the moment you send.',
            x: 85.8,
            y: 77.8,
          },
          {
            title: 'Continue to check and send',
            text: 'The bar shows how many required questions are left. Files and links you add go straight into the project’s folder.',
            x: 87.1,
            y: 94.6,
          },
        ],
      },
      {
        title: 'Check the brief',
        lead: 'Exactly what the creative team will get, section by section.',
        shot: shot(guestCheckImg, 'The Check and send screen'),
        points: [
          {
            title: 'What this request is',
            text: 'A plain summary in one paragraph.',
            x: 46.4,
            y: 42.2,
          },
          {
            title: 'Questions from the project manager',
            text: 'A few questions the PM would ask anyway. Answering now saves a round of back and forth.',
            x: 46.4,
            y: 71.1,
          },
          {
            title: 'What happens next',
            text: 'The right side says who approves and what is made when it is sent.',
            x: 85.8,
            y: 79.5,
          },
          {
            title: 'Send request',
            text: 'Turns dark when everything required is answered.',
            x: 90.7,
            y: 94.6,
          },
        ],
      },
      {
        title: 'Send',
        lead: 'Say who is sending it.',
        shot: shot(guestSendImg, 'Who is sending this?'),
        points: [
          {
            title: 'Your name',
            text: 'So the creative team knows who to reach.',
            x: 50,
            y: 53.4,
          },
          {
            title: 'Your email',
            text: 'The email you confirmed with the access key sends straight away. A different email gets a 6-digit code first.',
            x: 50,
            y: 62.8,
          },
          {
            title: 'Send request',
            text: 'The team has your brief, and the person who shared the link with you is told.',
            x: 50,
            y: 70.6,
          },
        ],
      },
    ],
    done: {
      text: 'That is the whole path. Ready to send yours?',
      label: 'Start a request',
      href: '{base}/forms',
    },
  },
  {
    slug: 'access-key',
    audience: 'guest',
    title: 'The link and the access key',
    lead: 'How you get in without an account, and why you are asked for your email only once.',
    minutes: 1,
    tone: 'sky',
    icon: 'key',
    steps: [
      {
        title: 'Two ways in',
        lead: 'You arrive through a link someone shared with you, or from the sign-in page.',
        shot: shot(signInImg, 'The sign-in page'),
        points: [
          {
            title: 'Send a request without signing in',
            text: 'On the sign-in page. It always works, also when you have lost the link you were sent.',
            x: 50,
            y: 73.8,
          },
          {
            title: 'A shared link',
            text: 'Made for you by someone in the team. It opens the same forms.',
          },
        ],
      },
      {
        title: 'The access key',
        lead: 'Before the forms open, you confirm your work email once.',
        shot: shot(accessKeyImg, 'Get your access key'),
        points: [
          {
            title: 'Work email',
            text: 'Only emails on the company’s allowed domains get a key. Anyone else is told so right away.',
            x: 50,
            y: 52.3,
          },
          {
            title: 'Email me the access key',
            text: 'A 6-digit key arrives by email. Type it once: it unlocks this device for 30 days.',
            x: 50,
            y: 59.8,
          },
          {
            title: 'One confirmation for everything',
            text: 'The same key opens “Your requests” and lets you send without another code.',
          },
        ],
        note: 'Didn’t get the email? Check spam, then ask for the key again. On a new device or browser you confirm once more.',
      },
    ],
    done: {
      text: 'You are in. Next: send a request.',
      label: 'Guide: Send a request',
      href: '{base}/help/send-a-request',
    },
  },
  {
    slug: 'your-requests',
    audience: 'guest',
    title: 'Follow what you sent',
    lead: 'Where to see your requests and ask about them.',
    minutes: 1,
    tone: 'white',
    icon: 'list',
    steps: [
      {
        title: 'Your requests',
        lead: 'Open “Your requests” in the menu.',
        shot: shot(guestYourRequestsImg, 'The Your requests screen'),
        tryIt: { label: 'Open Your requests', href: '/track' },
        points: [
          {
            title: 'Already signed in',
            text: 'The access key opened it: there is no second code.',
            x: 8.5,
            y: 43.4,
          },
          {
            title: 'Only your own',
            text: 'The requests sent with your email, nothing else. Open one for its status and files.',
            x: 43.9,
            y: 20.8,
          },
          {
            title: 'Ask about them',
            text: 'A small assistant answers where each request is and what is due, e.g. “Where is my latest request?”.',
            x: 83.1,
            y: 37.8,
          },
          {
            title: 'Sign out',
            text: 'On a shared computer, sign out when you are done.',
            x: 93.1,
            y: 11.3,
          },
        ],
        note: 'You also get an email with the links when a request is sent.',
      },
    ],
    done: {
      text: 'That is where you’ll find everything you send.',
      label: 'Open Your requests',
      href: '/track',
    },
  },
];

const GUEST_QUIZ: HelpQuestion[] = [
  {
    question: 'How often do you type the access key?',
    options: [
      'Every time you open the link',
      'Once per device, then it is remembered for 30 days',
      'Never',
    ],
    answer: 1,
    why: 'One confirmation unlocks the forms and “Your requests” on that device for 30 days.',
  },
  {
    question: 'Your first deadline is in 3 working days. What happens after you send?',
    options: [
      'The creative team starts right away',
      'The PM or creative manager approves it first',
      'It is refused automatically',
    ],
    answer: 1,
    why: 'Under 5 Texas working days a request is urgent and is approved before the team starts. The form tells you before you send.',
  },
  {
    question: 'Where do you see what happened to a request you sent?',
    options: ['Nowhere without an account', 'In “Your requests”', 'Only by email to the team'],
    answer: 1,
    why: '“Your requests” lists everything sent with your email, with its status.',
  },
];

const GUEST_FAQS: HelpFaq[] = [
  {
    question: 'Do I need an account?',
    answer:
      'No. You confirm your work email once with an access key, and that is enough to send requests and follow them.',
  },
  {
    question: 'I didn’t get the access key.',
    answer:
      'Check your spam folder and that you typed your work email. Keys are only sent to emails on the company’s allowed domains; if yours is not one of them, ask the person who shared the link.',
  },
  {
    question: 'Can I stop and continue later?',
    answer:
      'Yes. The draft saves on its own while you fill it in. Open the same link on the same device to pick it up.',
  },
  {
    question: 'Who gets my request?',
    answer:
      'The creative team, with a complete brief. The person who shared the link with you is told as well.',
  },
  {
    question: 'I need to change something after sending.',
    answer:
      'Reply to the email you got when the request was sent, or tell the person who shared the link. Say what changes and why.',
  },
];

// ───────────────────────────── Packs ─────────────────────────────

const GROUPS: Record<HelpAudience, Omit<HelpGroup, 'guides'>> = {
  employee: {
    audience: 'employee',
    title: 'Step-by-step guides',
    lead: 'Each one walks you through the real screens: what to click, and what each part is for.',
  },
  approver: {
    audience: 'approver',
    title: 'For approvers',
    lead: 'You are on the approvers list. This part is only shown to people who are.',
  },
  admin: {
    audience: 'admin',
    title: 'For admins',
    lead: 'Running the app: people, accounts, domains, merch and feedback. Only admins see this part.',
  },
  guest: {
    audience: 'guest',
    title: 'Step-by-step guides',
    lead: 'Each one walks you through the real screens: what to click, and what each part is for.',
  },
};

/** The Help of someone with an account: an employee's guides, plus what their extra duties add. */
export function accountHelp({ admin, approver }: { admin: boolean; approver: boolean }): HelpPack {
  const groups: HelpGroup[] = [{ ...GROUPS.employee, guides: EMPLOYEE_GUIDES }];
  if (approver) groups.push({ ...GROUPS.approver, guides: APPROVER_GUIDES });
  if (admin) groups.push({ ...GROUPS.admin, guides: ADMIN_GUIDES });
  return {
    role: admin ? 'Admin' : approver ? 'Employee · Approver' : 'Employee',
    base: '/help',
    groups,
    quiz: [...EMPLOYEE_QUIZ, ...(approver ? APPROVER_QUIZ : []), ...(admin ? ADMIN_QUIZ : [])],
    faqs: EMPLOYEE_FAQS,
    videos: [...EMPLOYEE_VIDEOS, ...(approver ? APPROVER_VIDEOS : [])],
    practice: { fields: PRACTICE_FIELDS, scenarios: PRACTICE_SCENARIOS },
    admin,
  };
}

/** The Help of someone on a public link: only what a guest does. */
export function guestHelp(token: string): HelpPack {
  const base = `/l/${token}`;
  const fill = (href: string) => href.replace('{base}', base);
  const guides = GUEST_GUIDES.map((g) => ({
    ...g,
    done: { ...g.done, href: fill(g.done.href) },
    steps: g.steps.map((s) =>
      s.tryIt ? { ...s, tryIt: { ...s.tryIt, href: fill(s.tryIt.href) } } : s,
    ),
  }));
  return {
    role: 'Guest',
    base: `${base}/help`,
    groups: [{ ...GROUPS.guest, guides }],
    quiz: GUEST_QUIZ,
    faqs: GUEST_FAQS,
    videos: [],
    practice: { fields: PRACTICE_FIELDS, scenarios: PRACTICE_SCENARIOS },
    admin: false,
  };
}

/** One guide of a pack, with the one that follows it; undefined when this reader has no such guide. */
export function findGuide(pack: HelpPack, slug: string) {
  const all = pack.groups.flatMap((g) => g.guides);
  const index = all.findIndex((g) => g.slug === slug);
  if (index < 0) return undefined;
  return { guide: all[index]!, next: all[index + 1], position: index + 1, total: all.length };
}

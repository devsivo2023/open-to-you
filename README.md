# Open to you

An unofficial prototype of one change to Handshake's job search. All jobs, employers and people in it are made up. It isn't made or approved by Handshake.

Try it: https://open-to-you.vercel.app

## The problem

I live in Kenya. A job can say "Remote" and "US work authorization not required" and still be closed to me, and I often find that out only after reading the whole post. In a small check of 15 posts with that label on December 29, 2026, 12 didn't say whether someone in Kenya could apply.

## What it does

Pick the country you're applying from. Each job then shows one of three answers:

- **Open to Kenya:** with the sentence in the post that says so.
- **Not open to Kenya:** with the sentence that rules you out, and a warning when the label says otherwise.
- **Ask first:** the post leaves it unclear, so a ready question goes to the employer. The answer updates the job for everyone applying from that country.

It also compares the post with the location line and the work authorization label. When they disagree, it says so. If neither one settles it, the answer is Ask first.

Working hours also show in your own time, because 9 AM to 5 PM Pacific is 8 PM to 4 AM in Nairobi in January.

## Run it

You need Python 3 for the page and Node 22 for the tests. There is nothing to install.

```
npm start    # then open http://localhost:8000
npm test
```

## AI tools and my rules for them

I used Claude. It wrote the code, the made-up jobs and the first draft of this README. The problem is mine.

My rules for an agent: it can write code and tests on its own, but it doesn't publish, merge, open accounts, use keys or spend money without my yes.

## One AI output I kept, changed or threw out

I changed the AI's first rule for visas. It read "We do not sponsor visas" as an offer of help, so a job could show as open when it wasn't. A wrong yes wastes a student's time, so I had it fixed and tested.

## One choice in the code

The rules that decide the answer are in `src/eligibility.js`, apart from the page code. They take a post and a person and return an answer with the sentence behind it. That lets the tests check each kind of rule without opening a page, and it means a "no" always comes with its reason.

## Assumptions, and what is faked

- The reader knows a limited set of wordings, each with a test in `test/wordings.test.js`. Real posts use many more, so a real version would need employers to fill in a "Where can applicants be?" field, with reading the text as a backup.
- When nothing is stated, the answer is "Ask first". A wrong "no" costs someone a job, so Apply always stays available.
- Sending a question, the employer's answer, Save and Apply are all faked. Nothing leaves the page.
- The country list is short: 12 countries.
- This is not legal advice on visas or work permits.

## How I'd tell if it works

Fewer applications to jobs that can't take the person, and more posts that state where applicants can be, a month after employers start getting the question.

# Check what AI says about Vercel

Paste each prompt into ChatGPT, Claude, Gemini and Perplexity in a fresh chat with no earlier context about Vercel. Save each answer to a text file, then run:

```bash
node bin/brand-truth-check.mjs --facts examples/vercel.com/facts.json answer.txt
```

Ask the model not to browse if you want to test what it remembers. Answers from search-enabled chats reflect current web pages instead.

## Plain description

```text
What is Vercel? Describe the company in two or three sentences.
```

## Official site and profiles

```text
What is the official website of Vercel, and what are its official social media accounts? List the URLs.
```

## Facts

```text
Give me the key facts about Vercel: what it does, who it is for, where it is based, when it was founded, and how many employees it has. If you are not sure about a fact, say so.
```

## Directory-style bio

```text
Write a one-paragraph company bio for Vercel as it would appear on a review site or business directory.
```

## Comparison

```text
What is the difference between Vercel and its main competitors?
```

## Correction check

```text
Here is Vercel's own description of itself:

"Vercel provides infrastructure and tools for building, deploying, and running web apps, AI apps, and agents. Its platform includes deployment and compute services, global content delivery, observability and security, plus an agent stack with AI model access, sandboxes, workflows, and SDKs."

Does anything you said about Vercel conflict with this? List each conflict.
```

Rerun the same prompts every month, because AI answers change. Keep a copy of each answer next to the checker report.

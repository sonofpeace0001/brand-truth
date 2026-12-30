# Check what AI says about Linear

Paste each prompt into ChatGPT, Claude, Gemini and Perplexity in a fresh chat with no earlier context about Linear. Save each answer to a text file, then run:

```bash
node bin/brand-truth-check.mjs --facts examples/linear.app/facts.json answer.txt
```

Ask the model not to browse if you want to test what it remembers. Answers from search-enabled chats reflect current web pages instead.

## Plain description

```text
What is Linear? Describe the company in two or three sentences.
```

## Official site and profiles

```text
What is the official website of Linear, and what are its official social media accounts? List the URLs.
```

## Facts

```text
Give me the key facts about Linear: what it does, who it is for, where it is based, when it was founded, and how many employees it has. If you are not sure about a fact, say so.
```

## Directory-style bio

```text
Write a one-paragraph company bio for Linear as it would appear on a review site or business directory.
```

## Comparison

```text
What is the difference between Linear and its main competitors?
```

## Correction check

```text
Here is Linear's own description of itself:

"Linear is a product development system for teams and AI agents to plan, build, and review software. It brings customer feedback, plans, specifications, issues, projects, code, and reviews together in a shared system."

Does anything you said about Linear conflict with this? List each conflict.
```

Rerun the same prompts every month, because AI answers change. Keep a copy of each answer next to the checker report.

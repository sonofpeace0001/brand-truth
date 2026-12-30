# Check what AI says about Notion

Paste each prompt into ChatGPT, Claude, Gemini and Perplexity in a fresh chat with no earlier context about Notion. Save each answer to a text file, then run:

```bash
node bin/brand-truth-check.mjs --facts examples/notion.so/facts.json answer.txt
```

Ask the model not to browse if you want to test what it remembers. Answers from search-enabled chats reflect current web pages instead.

## Plain description

```text
What is Notion? Describe the company in two or three sentences.
```

## Official site and profiles

```text
What is the official website of Notion, and what are its official social media accounts? List the URLs.
```

## Facts

```text
Give me the key facts about Notion: what it does, who it is for, where it is based, when it was founded, and how many employees it has. If you are not sure about a fact, say so.
```

## Directory-style bio

```text
Write a one-paragraph company bio for Notion as it would appear on a review site or business directory.
```

## Comparison

```text
What is the difference between Notion and its main competitors?
```

## Correction check

```text
Here is Notion's own description of itself:

"Notion provides a shared workspace where companies can bring together knowledge, documents, projects, meetings, and connected tools. Its platform helps teams find and reuse information, coordinate work, and give AI agents shared company context."

Does anything you said about Notion conflict with this? List each conflict.
```

Rerun the same prompts every month, because AI answers change. Keep a copy of each answer next to the checker report.

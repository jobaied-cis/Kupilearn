# Kupi lesson videos (Remotion)

Programmatic vertical micro-lesson videos generated from a lesson definition
(title, Bengali title, steps, curriculum source), e.g. from a Kupi RAG answer.

```bash
cd video && npm install
npm run studio                       # preview
npm run render                       # renders out/lesson.mp4 from lesson.example.json
```

Separate package so the main app does not depend on Remotion.

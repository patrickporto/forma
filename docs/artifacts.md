[← Forma](../README.md)

# Inside Forma’s artifact system

A client has approved a proposal. You need to change one paragraph, check the original wording and send the update without asking everyone to replace their bookmark. In Forma, those are three operations on one document.

The key design choice is that **the conversation, the editable work and the published version can move independently**. A message can explain a decision. A revision records the result. A public link determines what a reader sees.

## Three ways into the same library

```mermaid
flowchart LR
  A[Ask in chat] --> B[Model tool]
  B --> C[Artifact]
  D[Create in editor] --> C
  E[Upload files] --> C
  C --> F[Chat panel]
  C --> G[Project view]
  C --> H[Library]
  H --> I[Folders, tags and favorites]
  F --> J[Source conversation]
```

Upload a brief directly into a folder and Forma creates a source conversation for the batch without calling a model. You can find the file later through its folder, then return to the conversation when you need its background.

**Projects and folders answer different questions.** A project determines which conversations belong together and contributes instructions to future turns. A folder determines where you find things. A designer can gather approved logos from several projects in one folder without mixing client instructions.

## What changes when you press Save?

Suppose a draft says the launch is in June. You change it to July. You want the June draft available for review, but you want retrieval to find July when you ask about the current plan.

```mermaid
sequenceDiagram
  participant E as Editor or model tool
  participant G as Forma gateway
  participant S as SQLite
  E->>G: Save document based on v1
  G->>S: Check latest version and chat availability
  alt Base is current
    G->>S: Append v2 with blocks and plain text
    G->>S: Record a conversation event
    G->>S: Replace the document's retrieval chunks
    G-->>E: Return document ID and version 2
  else Another edit has landed
    G-->>E: Ask the editor to reopen the latest version
  end
```

The [revision function](../src/store.ts) saves structured blocks for editing and a text representation for indexing. Older revisions remain available in history. The retrieval index for that document follows its latest save. Earlier messages can still mention June, so this is not a guarantee about every model answer.

Two tabs can start on the same draft. Once one saves, the other has a stale base. Forma rejects that save so you can reopen the latest version before applying the second change. It does not automatically merge edits.

## Different work needs different editors

| Artifact | What you can return to |
| --- | --- |
| Document | Structured blocks, revision history and notes anchored to a revision. Save an older draft as a new revision to revisit an idea. |
| HTML page | Versioned HTML with a code editor, preview, split view and mobile viewport. |
| React site | A revision containing source files, dependency declarations and tests. Editing triggers a preview rebuild. |
| Image | The original and derived images. Mask a region, compare results and return a selected image to chat. |
| Uploaded file | The original attachment and its source conversation. Supported formats also contribute extracted text to search. |

The document save sequence above applies to documents. An uploaded file does not acquire a block editor, and image variants use parent relationships rather than document revision numbers.

## Publish a revision without publishing the conversation

```mermaid
flowchart LR
  A[Proposal] --> B[v1 Friday]
  B --> C[v2 Monday draft]
  C --> D[v3 Approved]
  P[Public URL] -->|Initially| B
  P -.->|After explicit update| D
  Q[Private bookmark for v2] --> C
```

The two arrows from the public URL show successive states. Only one version is served at a time.

1. Open **Share and publish** on the document or site and select v1.
2. Keep editing privately. Bookmark `/artifact/<id>?v=2` to return to the draft. The server checks ownership even when someone knows the URL.
3. Publish v3 at the existing address when it is approved. Select v1 again to roll back.
4. Unpublish to revoke future access. Publishing again after revocation creates a new address.

> [!WARNING]
> Anyone with a `/public/<token>` link can open and forward it, even if guest access is disabled. Revocation cannot recall downloaded copies. Temporary conversations do not support publication.

## What survives deletion?

Deleting a message preserves its artifacts. Deleting a folder moves its contents up one level. Deleting a document removes all its revisions. Deleting the source conversation also removes its associated work. Export important outputs and back up the server before bulk deletion.

For executable examples, see the [deletion tests](../src/deletion.test.ts), [publishing tests](../test-publish.ts) and [private route tests](../test-routes.ts).

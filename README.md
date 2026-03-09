# Book Search App (Open Library)

A simple single-page app that lets you search for books by **Title**, **Author**, **ISBN**, etc. Results display key data like **Title**, **Author**, **Published Date**, **Cover image**, and a link for more info on Open Library.

## Run it locally

Because browsers often block `fetch()` calls from `file://` pages, run a tiny local web server:

```powershell
cd "C:\Users\simoh\Downloads\book-search-app"
python -m http.server 5173
```

Then open:

- `http://localhost:5173/`

## How to search

You can use normal text queries:

- `The Hobbit`
- `Tolkien`

The app now uses the [Open Library Search API](https://openlibrary.org/dev/docs/api/search), which supports flexible full-text queries over titles, authors, and more.

## Features included

- Search input + submit
- Calls the Open Library Search API and renders a list of books
- External link per book (**More info** on Open Library) when available
- Responsive layout (1 / 2 / 3 columns depending on screen size)
- Loading skeleton animation while fetching results

## Notes

- Data quality can vary between works; some books may have missing covers or metadata.

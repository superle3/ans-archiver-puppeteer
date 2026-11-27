# ANS Archiver

A web scraper for downloading assignment submissions and corrections from the ANS (ans.app) platform. This tool allows students to archive their exam attempts, including PDFs and grading details, since they don't always open their api to student...

> [!NOTE]
> This is a rewrite of [ans archiver in python](https://github.com/superle3/ans_archiver). This is a new project to keep the pip install of that project intact and not have 2 codebases in 1.
> To include more things of the gradings, python would have become too complex for the task compared to javascript.

## Installation

1. Clone this repo and cd into this repo.

2. Run `uv sync` and `npm install` inside this repo (or use any other python/js package manager).

3. Activate the python virtual environment if you created one (only needed for annotating pdfs).

4. Setup environment variables in a `.env` file in the root of the cloned repo.

## Configuration

Create a `.env` file with or pass them into the cli options as:

- `BASE_PATH`/`--base-path`: Directory to save archives (optional, defaults to "downloads" in this directory).
- `CHROME_EXECUTABLE_PATH`/`--chrome-executable-path`: Path to chrome executable. Defaults to `chrome`, which works if its in PATH.
- `YEAR`/`--year`: The year to download, if not specified it will add buttons to the page which let you choose that way.

> [!NOTE]
> Command line options will take priority over the variables in the `.env` file.

## Usage

1. Run `npm run fetch`

> [!NOTE]
> Don't reload the page, as this will exit the download state.

2. Navigate to the course/assignment you want to download. Or a view of all courses.
3. Click the download button, this will download all results of the current view.
   The pages need to be rendered for some features to work, thus they are shortly rendered in another tab and closed afterwards.
4. Run `npm run annotater` to insert the annotations to the pdfs (python environment required for pymupdf).

## Troubleshooting

- other errors/warnings: ans might have changed their ui, causing the webscraping to break, create an issue of the url where the problem arises with the error message.
- This program shouldn't change because of language settings in ans, but its only tested on English. As a last resort try changing it to English.

## Contributing

All contributions are welcome. If the webscraper is broken for a particular page, you can either save that page in the code or open the url in the browser, go to `Networks`, inspect the broken url and check the response tab for the initial html of that url and finally you can inspect that html in a code editor to see what possible changes need to be made.

If you like this project, consider leaving a star.

## License

The source code of this project falls under the [MIT](LICENSE), but it uses libraries with license AGPLv3 (thus a fully distributed version of this falls under AGPLv3).

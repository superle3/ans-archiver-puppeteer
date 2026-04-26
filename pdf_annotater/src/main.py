import json
from pathlib import Path
from typing import cast
import fitz
from argparse import ArgumentParser
from colorama import Fore


class Arguments:
    pdf_path: str
    annotations_path: str


parser = ArgumentParser(
    description="Annotate a PDF file with the provided annotations."
)
parser.add_argument("pdf_path", type=str, help="Path to the PDF file to annotate.")
parser.add_argument(
    "annotations_path",
    type=str,
    help="Path to the JSON file containing the annotations.",
)
args = parser.parse_args(namespace=Arguments)
if not args.pdf_path or not args.annotations_path:
    print("Both pdf_path and annotations_path are required.")
    exit(1)

with open(args.annotations_path, "r", encoding="utf-8") as f:
    parsed_annotations = json.load(f)

doc = fitz.open(args.pdf_path)


def annotate_pdf(
    doc: fitz.Document,
    annotations_data: dict,
    pdf_path: Path,
) -> None:
    annotation_content = annotations_data["content"]
    point_comments = [
        annotation for annotation in annotation_content if annotation["type"] == "point"
    ]
    drawings = [
        annotation
        for annotation in annotation_content
        if annotation["type"] == "drawing"
    ]
    the_rest = [
        annotation
        for annotation in annotation_content
        if annotation["type"] not in ("point", "drawing")
    ]
    if the_rest:
        print(
            "Some annotation types were not processed:",
            [ann["type"] for ann in the_rest],
        )
    for comment in point_comments:
        page_count: int = comment["page"]
        text = comment["text"]
        if page_count > len(doc):
            print(
                Fore.RED
                + f"Annotation page {page_count} exceeds document page count {len(doc)}. Skipping annotation.\n {pdf_path}"
            )
            continue
        page = doc[page_count - 1]
        point = fitz.Point(comment["x"], comment["y"])
        annot = page.add_text_annot(point, text)
        annot.set_name("Comment")
        info = annot.info
        info["title"] = "Annotation from ANS"
        annot.set_info(info)
        annot.update()

    # Process drawing annotations
    for drawing in drawings:
        page_num: int = drawing["page"]
        if page_num > len(doc):
            print(
                Fore.RED
                + f"Annotation page {page_num} exceeds document page count {len(doc)}. Skipping annotation.\n {pdf_path}"
            )
            continue
        page = doc[page_num - 1]
        lines: list[list[float]] = drawing["lines"]
        try:
            # format of #RRGGBBAA or #RRGGBB
            colors = cast(list[str], drawing["color"])
            color = colors[0:3]
            opacity = colors[3] if len(colors) > 3 else 1.0
        except ValueError:
            print(f"Can't parse drawing color: {drawing['color']}")
            # Default to black if color parsing fails
            color = (0.0, 0.0, 0.9)
            opacity = 1.0
        width: int = drawing["width"]

        # Draw lines by connecting consecutive points
        for i in range(len(lines) - 1):
            point1 = fitz.Point(*lines[i])
            point2 = fitz.Point(*lines[i + 1])
            page.draw_line(
                point1, point2, color=color, width=width, stroke_opacity=opacity
            )

    doc.save(pdf_path)


pdf_path = Path(args.pdf_path)
pdf_annotations_path = pdf_path.with_suffix(".annotations.pdf")
annotate_pdf(doc, parsed_annotations, pdf_annotations_path)

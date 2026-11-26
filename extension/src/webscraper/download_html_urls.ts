import type { Session } from "../session/session";

export async function download_html_urls(html: Document, session: Session): Promise<Document> {
	const new_html = html.cloneNode(true) as Document;
	const a_nodes = new_html.querySelectorAll("a");
	const js_nodes = new_html.querySelectorAll("script[src^='http']");
	const css_nodes = new_html.querySelectorAll("link[rel='stylesheet'][href^='http']");
	const meta_nodes = new_html.querySelectorAll("meta[content^='http']");
	const favicon_nodes = new_html.querySelectorAll("[href^='http']");
	const href_nodes = new_html.querySelectorAll("[href^='http']");
	
	const set_href_nodes = new Set([
        ...a_nodes,
        // ...js_nodes,
        ...css_nodes,
        // ...meta_nodes,
        ...favicon_nodes,
        ...href_nodes,
    ]);
	const set_src_nodes = new Set([
		...js_nodes,
	]);
	const set_content_nodes = new Set([
		...meta_nodes,
	]);
	const promises = [
		...Array.from(set_href_nodes).map((node) => replace_node_attribute_with_base64(node, "href", session)),
		...Array.from(set_src_nodes).map((node) => replace_node_attribute_with_base64(node, "src", session)),
		...Array.from(set_content_nodes).map((node) => replace_node_attribute_with_base64(node, "content", session)),
	]
	await Promise.all(promises);
	console.log(new_html.querySelectorAll("a[href^='http']").length);
	return new_html;	
}

async function replace_node_attribute_with_base64(node: Element, attribute: string, session: Session) {
	const url = node.getAttribute(attribute);
	if (url) {
		const base64 = await replace_url_with_base64(url, session);
		console.log(`Replaced ${url} with ${base64}`);
		node.setAttribute(attribute, base64);
	}
}


async function replace_url_with_base64(url: string, session: Session): Promise<string> {
	const blob = await session
        .get_blob(new URL(url))
        .catch((e) => console.error(`Failed to fetch ${url}: ${e}`) ?? null);
	if (!blob) {
		return url;
	}
	const base64 = await new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onloadend = () => {
			const base64data = reader.result as string;
			resolve(base64data);
		};
		reader.onerror = reject;
		reader.readAsDataURL(blob);
	})
	return base64;
}

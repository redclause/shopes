export function starterIdeas(raw: string) {
  const term = raw.trim().replace(/\s+/g, " ");
  const ka = /[ა-ჰ]/.test(term);
  const title = term.charAt(0).toUpperCase() + term.slice(1);
  const short = /\b(to|for|vs|or|and|of|in|with|from|the|a|an)$/i.test(term);
  const commercial =
    /\b(best|price|vs|compare|reviews?|buy|cost|alternative|cheap)\b|ფასი|შედარება/i.test(
      term,
    );
  const question =
    /^(how|what|why|when|where|can|which|who|does|is|როგორ|რატომ|სად|რა)(\s|$)/i.test(
      term,
    );
  const subject = title.replace(/[?.!]+$/, "");
  const guide = ka
    ? {
        title: subject + " — პრაქტიკული გზამკვლევი",
        description:
          "ახსენით, რას ნიშნავს „" +
          term +
          "“. აჩვენეთ ერთი პრაქტიკული მაგალითი და მიუთითეთ, რომელი შეცდომის თავიდან აცილება შეუძლია მკითხველს.",
      }
    : {
        title: question
          ? subject + "? A practical answer"
          : subject + " explained with a practical example",
        description:
          "Answer the main question behind “" +
          term +
          "” in the opening paragraph. Walk through one concrete example and explain how the reader can check the result.",
      };
  const compare = ka
    ? {
        title: subject + " — როგორ შევადაროთ ვარიანტები",
        description:
          "შეადარეთ „" +
          term +
          "“-თან დაკავშირებული ვარიანტები ფასის, გამოყენებისა და შეზღუდვების მიხედვით. განმარტეთ, ვისთვისაა თითოეული შესაფერისი.",
      }
    : {
        title: subject + " — what to compare before choosing",
        description:
          "Compare the options someone searching for “" +
          term +
          "” would consider. Explain who each option suits, where it falls short and which costs to verify.",
      };
  const steps = ka
    ? {
        title: subject + " — ნაბიჯები და ხშირი შეცდომები",
        description:
          "„" +
          term +
          "“-ით დაინტერესებულ მკითხველს აჩვენეთ პირველი ნაბიჯი, მოსალოდნელი დაბრკოლება და შედეგის შემოწმების გზა.",
      }
    : {
        title: subject + " — a step-by-step checklist",
        description:
          "Use “" +
          term +
          "” as the starting point for a task. List prerequisites, demonstrate the essential steps and close with a troubleshooting checklist.",
      };
  return {
    short,
    ideas: commercial
      ? [compare, guide, steps]
      : question
        ? [guide, steps, compare]
        : [guide, compare, steps],
  };
}
export function parseIdeas(raw: string) {
  const data = JSON.parse(
    raw
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, ""),
  );
  if (
    !Array.isArray(data) ||
    data.length !== 3 ||
    data.some(
      (x) =>
        typeof x?.title !== "string" ||
        !x.title.trim() ||
        x.title.length > 180 ||
        typeof x.description !== "string" ||
        !x.description.trim() ||
        x.description.length > 650,
    ) ||
    new Set(data.map((x) => x.title.trim().toLowerCase())).size !== 3
  )
    throw Error("Invalid ideas");
  return data.map(({ title, description }) => ({
    title: title.trim() as string,
    description: description.trim() as string,
  }));
}

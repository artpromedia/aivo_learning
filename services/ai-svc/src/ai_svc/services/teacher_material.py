"""Teacher material bounds shared by term parsing and lesson prompts."""

MAX_TEACHER_MATERIAL_EXCERPTS = 6
MAX_TEACHER_MATERIAL_TEXT = 1200
MAX_TEACHER_MATERIAL_TOTAL = 4000


def bounded_teacher_material_text(text: str) -> tuple[str, int]:
    """Clip whole characters and count their UTF-16 units to match the wire caps."""
    length = 0
    for index, char in enumerate(text):
        length += 2 if ord(char) > 0xFFFF else 1
        if length > MAX_TEACHER_MATERIAL_TEXT:
            text = text[:index].rstrip()
            length = len(text.encode("utf-16-le", errors="surrogatepass")) // 2
            break
    return text, length

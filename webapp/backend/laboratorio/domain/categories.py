"""Fixed catalog of number categories for the «Categoría» laboratory system.

Each category is a static set of the numbers 00-99 (``0`` is 00). The sets come from the
category analysis of the Leidsa/Loteka cycles (the 100 user categories) and are ported here as
plain data: nothing is computed at import time. Only non-empty categories of at most 50 numbers
are offered (a lab never covers more than 50 numbers), and a set that several names share
appears once, under its first name.
"""

import math
from dataclasses import dataclass


def _numbers(text: str) -> tuple[int, ...]:
    return tuple(int(token) for token in text.split())


@dataclass(frozen=True, slots=True)
class Category:
    id: str
    label: str
    numbers: tuple[int, ...]  # ascending

    @property
    def size(self) -> int:
        return len(self.numbers)


CATEGORIES: tuple[Category, ...] = (
    Category(
        "pares",
        "Pares",
        _numbers(
            "0 2 4 6 8 10 12 14 16 18 20 22 24 26 28 30 32 34 36 38 40 42 44 46 48 50 52 54 56 58 "
            "60 62 64 66 68 70 72 74 76 78 80 82 84 86 88 90 92 94 96 98"
        ),
    ),
    Category(
        "impares",
        "Impares",
        _numbers(
            "1 3 5 7 9 11 13 15 17 19 21 23 25 27 29 31 33 35 37 39 41 43 45 47 49 51 53 55 57 59 "
            "61 63 65 67 69 71 73 75 77 79 81 83 85 87 89 91 93 95 97 99"
        ),
    ),
    Category(
        "primos",
        "Primos",
        _numbers("2 3 5 7 11 13 17 19 23 29 31 37 41 43 47 53 59 61 67 71 73 79 83 89 97"),
    ),
    Category(
        "coprimos_con_100",
        "Coprimos con 100",
        _numbers(
            "1 3 7 9 11 13 17 19 21 23 27 29 31 33 37 39 41 43 47 49 51 53 57 59 61 63 67 69 71 "
            "73 77 79 81 83 87 89 91 93 97 99"
        ),
    ),
    Category(
        "potencias_de_primos",
        "Potencias de primos",
        _numbers(
            "2 3 4 5 7 8 9 11 13 16 17 19 23 25 27 29 31 32 37 41 43 47 49 53 59 61 64 67 71 73 "
            "79 81 83 89 97"
        ),
    ),
    Category("cuadrados_perfectos", "Cuadrados perfectos", _numbers("0 1 4 9 16 25 36 49 64 81")),
    Category("cubos_perfectos", "Cubos perfectos", _numbers("0 1 8 27 64")),
    Category("triangulares", "Triangulares", _numbers("0 1 3 6 10 15 21 28 36 45 55 66 78 91")),
    Category("fibonacci", "Fibonacci", _numbers("0 1 2 3 5 8 13 21 34 55 89")),
    Category("factoriales", "Factoriales", _numbers("1 2 6 24")),
    Category("potencias_de_2", "Potencias de 2", _numbers("1 2 4 8 16 32 64")),
    Category("potencias_de_10", "Potencias de 10", _numbers("1 10")),
    Category("perfectos", "Perfectos", _numbers("6 28")),
    Category(
        "abundantes",
        "Abundantes",
        _numbers("12 18 20 24 30 36 40 42 48 54 56 60 66 70 72 78 80 84 88 90 96"),
    ),
    Category("intocables", "Intocables", _numbers("2 5 52 88 96")),
    Category("capicuas_2_cifras", "Capicúas (2 cifras)", _numbers("0 11 22 33 44 55 66 77 88 99")),
    Category("terminados_en_0", "Terminados en 0", _numbers("0 10 20 30 40 50 60 70 80 90")),
    Category("terminados_en_5", "Terminados en 5", _numbers("5 15 25 35 45 55 65 75 85 95")),
    Category("una_cifra_0009", "Una cifra (00-09)", _numbers("0 1 2 3 4 5 6 7 8 9")),
    Category("cero", "Cero", _numbers("0")),
    Category(
        "multiplos_de_3",
        "Múltiplos de 3",
        _numbers(
            "0 3 6 9 12 15 18 21 24 27 30 33 36 39 42 45 48 51 54 57 60 63 66 69 72 75 78 81 84 "
            "87 90 93 96 99"
        ),
    ),
    Category(
        "multiplos_de_5",
        "Múltiplos de 5",
        _numbers("0 5 10 15 20 25 30 35 40 45 50 55 60 65 70 75 80 85 90 95"),
    ),
    Category(
        "multiplos_de_7",
        "Múltiplos de 7",
        _numbers("0 7 14 21 28 35 42 49 56 63 70 77 84 91 98"),
    ),
    Category("multiplos_de_9", "Múltiplos de 9", _numbers("0 9 18 27 36 45 54 63 72 81 90 99")),
    Category(
        "harshad",
        "Harshad",
        _numbers(
            "1 2 3 4 5 6 7 8 9 10 12 18 20 21 24 27 30 36 40 42 45 48 50 54 60 63 70 72 80 81 84 90"
        ),
    ),
    Category(
        "felices",
        "Felices",
        _numbers("1 7 10 13 19 23 28 31 32 44 49 68 70 79 82 86 91 94 97"),
    ),
    Category(
        "malvados_bits_pares",
        "Malvados (bits pares)",
        _numbers(
            "0 3 5 6 9 10 12 15 17 18 20 23 24 27 29 30 33 34 36 39 40 43 45 46 48 51 53 54 57 58 "
            "60 63 65 66 68 71 72 75 77 78 80 83 85 86 89 90 92 95 96 99"
        ),
    ),
    Category(
        "odiosos_bits_impares",
        "Odiosos (bits impares)",
        _numbers(
            "1 2 4 7 8 11 13 14 16 19 21 22 25 26 28 31 32 35 37 38 41 42 44 47 49 50 52 55 56 59 "
            "61 62 64 67 69 70 73 74 76 79 81 82 84 87 88 91 93 94 97 98"
        ),
    ),
    Category("automorficos", "Automórficos", _numbers("0 1 5 6 25 76")),
    Category("kaprekar", "Kaprekar", _numbers("1 9 45 55 99")),
    Category("smith", "Smith", _numbers("4 22 27 58 85 94")),
    Category(
        "palindromicos",
        "Palindrómicos",
        _numbers("0 1 2 3 4 5 6 7 8 9 11 22 33 44 55 66 77 88 99"),
    ),
    Category(
        "divisibles_entre_4",
        "Divisibles entre 4",
        _numbers("0 4 8 12 16 20 24 28 32 36 40 44 48 52 56 60 64 68 72 76 80 84 88 92 96"),
    ),
    Category(
        "divisibles_entre_6",
        "Divisibles entre 6",
        _numbers("0 6 12 18 24 30 36 42 48 54 60 66 72 78 84 90 96"),
    ),
    Category(
        "divisibles_entre_8",
        "Divisibles entre 8",
        _numbers("0 8 16 24 32 40 48 56 64 72 80 88 96"),
    ),
    Category("divisibles_entre_12", "Divisibles entre 12", _numbers("0 12 24 36 48 60 72 84 96")),
    Category("divisibles_entre_25", "Divisibles entre 25", _numbers("0 25 50 75")),
    Category("divisibles_entre_50", "Divisibles entre 50", _numbers("0 50")),
    Category(
        "semiprimos",
        "Semiprimos",
        _numbers(
            "4 6 9 10 14 15 21 22 25 26 33 34 35 38 39 46 49 51 55 57 58 62 65 69 74 77 82 85 86 "
            "87 91 93 94 95"
        ),
    ),
    Category(
        "esfericos_3_factores",
        "Esféricos (3 factores)",
        _numbers("8 12 18 20 27 28 30 42 44 45 50 52 63 66 68 70 75 76 78 92 98 99"),
    ),
    Category("mersenne", "Mersenne", _numbers("1 3 7 15 31 63")),
    Category("fermat", "Fermat", _numbers("3 5 17")),
    Category("lucas", "Lucas", _numbers("1 2 3 4 7 11 18 29 47 76")),
    Category("pell", "Pell", _numbers("0 1 2 5 12 29 70")),
    Category("pentagonales", "Pentagonales", _numbers("1 5 12 22 35 51 70 92")),
    Category("hexagonales", "Hexagonales", _numbers("1 6 15 28 45 66 91")),
    Category("poderosos", "Poderosos", _numbers("1 4 8 9 16 25 27 32 36 49 64 72 81")),
    Category(
        "practicos",
        "Prácticos",
        _numbers(
            "1 2 4 6 8 12 16 18 20 24 28 30 32 36 40 42 48 54 56 60 64 66 72 78 80 84 88 90 96"
        ),
    ),
    Category(
        "abundantes_primitivos",
        "Abundantes primitivos",
        _numbers("12 18 20 30 42 56 66 70 78 88"),
    ),
    Category("keith", "Keith", _numbers("14 19 28 47 61 75")),
    Category(
        "alternantes_par_impar",
        "Alternantes (par/impar)",
        _numbers(
            "1 3 5 7 9 10 12 14 16 18 21 23 25 27 29 30 32 34 36 38 41 43 45 47 49 50 52 54 56 58 "
            "61 63 65 67 69 70 72 74 76 78 81 83 85 87 89 90 92 94 96 98"
        ),
    ),
    Category("estrobogramaticos", "Estrobogramáticos", _numbers("0 1 8 11 69 88 96")),
    Category(
        "de_la_suerte",
        "De la suerte",
        _numbers("1 3 7 9 13 15 21 25 31 33 37 43 49 51 63 67 69 73 75 79 87 93 99"),
    ),
    Category(
        "ulam",
        "Ulam",
        _numbers("1 2 3 4 6 8 11 13 16 18 26 28 36 38 47 48 53 57 62 69 72 77 82 87 97 99"),
    ),
    Category("catalan", "Catalan", _numbers("1 2 5 14 42")),
    Category("bell", "Bell", _numbers("1 2 5 15 52")),
    Category("motzkin", "Motzkin", _numbers("1 2 4 9 21 51")),
    Category("schroder", "Schröder", _numbers("1 2 6 22 90")),
    Category("tribonacci", "Tribonacci", _numbers("0 1 2 4 7 13 24 44 81")),
    Category("fibonacci_primos", "Fibonacci primos", _numbers("2 3 5 13 89")),
    Category("fibonacci_pares", "Fibonacci pares", _numbers("0 2 8 34")),
    Category(
        "suma_de_dos_cuadrados",
        "Suma de dos cuadrados",
        _numbers(
            "0 1 2 4 5 8 9 10 13 16 17 18 20 25 26 29 32 34 36 37 40 41 45 49 50 52 53 58 61 64 "
            "65 68 72 73 74 80 81 82 85 89 90 97 98"
        ),
    ),
    Category(
        "suma_de_dos_cubos",
        "Suma de dos cubos",
        _numbers("0 1 2 8 9 16 27 28 35 54 64 65 72 91"),
    ),
    Category(
        "cantidad_impar_de_divisores",
        "Cantidad impar de divisores",
        _numbers("1 4 9 16 25 36 49 64 81"),
    ),
    Category(
        "suma_de_cifras_prima",
        "Suma de cifras prima",
        _numbers(
            "2 3 5 7 11 12 14 16 20 21 23 25 29 30 32 34 38 41 43 47 49 50 52 56 58 61 65 67 70 "
            "74 76 83 85 89 92 94 98"
        ),
    ),
    Category(
        "suma_de_cifras_par",
        "Suma de cifras par",
        _numbers(
            "0 2 4 6 8 11 13 15 17 19 20 22 24 26 28 31 33 35 37 39 40 42 44 46 48 51 53 55 57 59 "
            "60 62 64 66 68 71 73 75 77 79 80 82 84 86 88 91 93 95 97 99"
        ),
    ),
    Category(
        "contienen_el_0_0009_10_20",
        "Contienen el 0 (00-09, 10,20..)",
        _numbers("0 1 2 3 4 5 6 7 8 9 10 20 30 40 50 60 70 80 90"),
    ),
    Category(
        "digitos_consecutivos",
        "Dígitos consecutivos",
        _numbers("1 10 12 21 23 32 34 43 45 54 56 65 67 76 78 87 89 98"),
    ),
    Category(
        "binario_palindromo",
        "Binario palíndromo",
        _numbers("0 1 3 5 7 9 15 17 21 27 31 33 45 51 63 65 73 85 93 99"),
    ),
    Category(
        "binario_con_igual_0_y_1",
        "Binario con igual 0 y 1",
        _numbers("2 9 10 12 35 37 38 41 42 44 49 50 52 56"),
    ),
)

_BY_ID = {category.id: category for category in CATEGORIES}


def get_category(category_id: object) -> Category | None:
    return _BY_ID.get(category_id) if isinstance(category_id, str) else None


def default_entry_after(size: int) -> int:
    """Draws without a first prize in the category that only 1 in 10 waits survive.

    ``ceil(ln 0.1 / ln(1 - size / 100))``: the streak a category of ``size`` numbers outlasts
    10 % of the time, the app's default for «entrar solo cuando esté atrasada».
    """
    return math.ceil(math.log(0.1) / math.log(1 - size / 100))

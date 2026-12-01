// Manifesto de posteres e dados de demonstracao dos filmes em cartaz (novembro de 2026).
// O catalogo do backend guarda so titulo, duracao e classificacao. O poster e a sinopse
// sao ligados ao filme pelo titulo, aqui no front. Posteres: Wikipedia, uso academico.
// A classificacao indicativa e um valor de demonstracao; confira no ClassInd antes de usar.

export const POSTERS = [
    {
        titulo: 'Jogos Vorazes: Amanhecer na Colheita',
        aliases: ['The Hunger Games: Sunrise on the Reaping'],
        arquivo: 'jogos-vorazes-amanhecer-na-colheita.jpg',
        duracao: 158,
        classificacao: 'QUATORZE_ANOS',
        sinopse: 'Vinte e quatro anos antes da saga original, Haymitch Abernathy é sorteado para o Massacre Quaternário e descobre o preço de sobreviver na arena.'
    },
    {
        titulo: 'Godzilla Minus Zero',
        arquivo: 'godzilla-minus-zero.jpg',
        duracao: 135,
        classificacao: 'QUATORZE_ANOS',
        sinopse: 'A continuação de Godzilla Minus One leva o Japão do pós-guerra de volta ao confronto com a criatura que surge do mar.'
    },
    {
        titulo: 'Ebenezer e os Fantasmas do Natal',
        aliases: ['Ebenezer'],
        arquivo: 'ebenezer.jpg',
        duracao: 116,
        classificacao: 'DOZE_ANOS',
        sinopse: 'Johnny Depp vive Ebenezer Scrooge nesta nova versão de Um Conto de Natal, de Charles Dickens: três fantasmas e uma última noite para mudar.'
    },
    {
        titulo: 'O Gatola da Cartola',
        aliases: ['The Cat in the Hat'],
        arquivo: 'o-gatola-da-cartola.png',
        duracao: 107,
        classificacao: 'LIVRE',
        sinopse: 'A animação baseada no clássico do Dr. Seuss: num dia de chuva, um gato de cartola transforma a casa de dois irmãos de cabeça para baixo.'
    },
    {
        titulo: 'Ramayana: O Nascimento de Uma Lenda',
        aliases: ['Ramayana', 'Ramayana: Part 1'],
        arquivo: 'ramayana.jpg',
        duracao: 195,
        classificacao: 'DOZE_ANOS',
        sinopse: 'A primeira parte da adaptação do épico indiano acompanha o príncipe Rama, o exílio na floresta e o início da guerra contra Ravana.'
    },
    {
        titulo: 'Eu Sou o Rocky',
        aliases: ['I Play Rocky'],
        arquivo: 'eu-sou-o-rocky.png',
        duracao: 128,
        classificacao: 'DOZE_ANOS',
        sinopse: 'Peter Farrelly dirige a cinebiografia da luta de um jovem Sylvester Stallone, vivido por Anthony Ippolito, para escrever e estrelar Rocky.'
    },
    {
        titulo: 'Drummer Boy',
        arquivo: 'drummer-boy.jpg',
        duracao: 128,
        classificacao: 'DOZE_ANOS',
        sinopse: 'Drama musical na Revolução Americana: dois irmãos em lados opostos da guerra, um no exército britânico e o outro como tambor do Exército Continental.'
    }
];

// Salas da programacao de demonstracao
export const SALAS_DEMO = [
    { nome: 'Sala 1 · Rialto', capacidade: 120 },
    { nome: 'Sala 2 · Odeon', capacidade: 96 },
    { nome: 'Sala 3 · Metro', capacidade: 60 }
];

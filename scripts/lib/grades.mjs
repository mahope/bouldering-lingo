// Approximate grade conversions for the grade converter on the grades page. Based on the comparison tables in
// the Wikipedia article "Grade (climbing)". Boulder and route grades are separate tables on purpose.
// Rows are ordered from easy to hard; a value may repeat when one grade spans several in another scale.

export const BOULDER_SCALES = ['font', 'v'];
export const BOULDER = [
    ['3', 'VB'], ['4', 'V0-'], ['4+', 'V0'], ['5', 'V1'], ['5+', 'V2'], ['6A', 'V3'], ['6A+', 'V3'], ['6B', 'V4'],
    ['6B+', 'V4'], ['6C', 'V5'], ['6C+', 'V5'], ['7A', 'V6'], ['7A+', 'V7'], ['7B', 'V8'], ['7B+', 'V8'], ['7C', 'V9'],
    ['7C+', 'V10'], ['8A', 'V11'], ['8A+', 'V12'], ['8B', 'V13'], ['8B+', 'V14'], ['8C', 'V15'], ['8C+', 'V16'], ['9A', 'V17']
];

// British technical grades describe the hardest move; above about 7b they are not used for whole routes ('').
export const ROUTE_SCALES = ['french', 'uiaa', 'yds', 'british'];
export const ROUTE = [
    ['4a', 'IV+', '5.5', '4a'], ['4b', 'V-', '5.6', '4a'], ['4c', 'V', '5.7', '4b'], ['5a', 'V+', '5.8', '4c'],
    ['5b', 'VI-', '5.9', '5a'], ['5c', 'VI', '5.10a', '5a'], ['6a', 'VI+', '5.10b', '5b'], ['6a+', 'VII-', '5.10c', '5b'],
    ['6b', 'VII', '5.10d', '5c'], ['6b+', 'VII+', '5.11a', '5c'], ['6c', 'VIII-', '5.11b', '6a'], ['6c+', 'VIII', '5.11c', '6a'],
    ['7a', 'VIII+', '5.11d', '6a'], ['7a+', 'IX-', '5.12a', '6b'], ['7b', 'IX-/IX', '5.12b', '6b'], ['7b+', 'IX', '5.12c', '6b'],
    ['7c', 'IX+', '5.12d', '6c'], ['7c+', 'X-', '5.13a', '6c'], ['8a', 'X-/X', '5.13b', '6c'], ['8a+', 'X', '5.13c', '7a'],
    ['8b', 'X+', '5.13d', '7a'], ['8b+', 'XI-', '5.14a', '7a'], ['8c', 'XI-/XI', '5.14b', '7b'], ['8c+', 'XI', '5.14c', '7b'],
    ['9a', 'XI+', '5.14d', '7b'], ['9a+', 'XI+/XII-', '5.15a', ''], ['9b', 'XII-', '5.15b', ''], ['9b+', 'XII', '5.15c', ''],
    ['9c', 'XII+', '5.15d', '']
];

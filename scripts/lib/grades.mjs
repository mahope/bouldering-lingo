// Approximate grade conversions for the grade converter on the grades page, from indhold/grader.json. Based on the
// comparison tables in the Wikipedia article "Grade (climbing)". Boulder and route grades are separate tables on purpose.
// Rows are ordered from easy to hard; a value may repeat when one grade spans several in another scale. British technical
// grades describe the hardest move; above about 7b they are not used for whole routes ('').
import { readContent } from './indhold.mjs';

const { boulder, route } = readContent('grader.json');
export const BOULDER_SCALES = boulder.scales;
export const BOULDER = boulder.rows;
export const ROUTE_SCALES = route.scales;
export const ROUTE = route.rows;

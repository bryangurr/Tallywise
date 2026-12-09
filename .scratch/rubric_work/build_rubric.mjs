import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const outputDir = "/Users/is543/Desktop/Code/Tallywise/.scratch/rubric_work/outputs/option-b-tallywise";
const outputPath = `${outputDir}/Tallywise_Option_B_Scorekeeping_App_Rubric.xlsx`;
await fs.mkdir(outputDir, { recursive: true });

const workbook = Workbook.create();
const sheet = workbook.worksheets.add("Project 2 Rubric");
sheet.showGridLines = true;

// Keep the same nine-column layout as the supplied rubric: the item uses A:F,
// Points uses G, Score uses H, and the final column carries deduction guidance.
sheet.getRange("A1").values = [["Name:"]];
sheet.mergeCells("B1:I1");
sheet.getRange("A1").format.font = { name: "Arial", size: 11, bold: true };
sheet.getRange("B1:I1").format.borders = { preset: "outside", style: "medium", color: "#C00000" };

sheet.mergeCells("A3:I3");
sheet.getRange("A3").values = [["Project 2 Rubric: Tallywise Scorekeeping App (OPTION B)"]];
sheet.getRange("A3:I3").format.font = { name: "Arial", size: 12, bold: true };

sheet.mergeCells("A5:F5");
sheet.getRange("A5").values = [["Item"]];
sheet.getRange("G5:H5").values = [["Points", "Score"]];
sheet.getRange("A5:I5").format.font = { name: "Arial", size: 11, bold: true };

const rows = [
  { row: 6, item: "Does the project compile? Does it compile without warnings?", points: 2 },
  { row: 7, item: "Are the required tasks all complete?", section: true },
  { row: 8, item: "1. The app displays stored games and lets the host resume an ongoing game.", points: 2 },
  { row: 9, item: "2. The game model includes its rules, players or teams, score trackers, rounds, scores, history, and result status.", points: 4 },
  { row: 10, item: "3. The user can browse games by name.", points: 2 },
  { row: 11, item: "4. The user can browse games by status, including ongoing and past games.", points: 2 },
  { row: 12, item: "5. The user can browse and reuse saved Rule presets.", points: 2 },
  { row: 13, item: "6. The user can search for Saved players by name when adding players to a game.", points: 2 },
  { row: 14, item: "7. There is a way to create, delete, and update Rule presets.", points: 2 },
  { row: 15, item: "8. There is a way to change the players, teams, trackers, and rules associated with a game or Rule preset.", points: 2 },
  { row: 16, item: "9. The user can create, rename, and delete device Saved players, and add a Saved player to a game.", points: 2 },
  { row: 17, item: "10. The user can create a game with individual or team scoring, trackers, round settings, and a win rule.", points: 2 },
  { row: 18, item: "11. Players can submit scores within their permissions; the host can review or correct scores and confirm or reopen a result.", points: 2 },
  { row: 19, item: "12. The app uses SQLite to store local games, Rule presets, and Saved players, and preserves play across restarts and offline use.", points: 2 },
  { row: 20, item: "13. On an iPad or tablet, the app adapts to the larger display and keeps game and score views readable at different sizes.", points: 2 },
  { row: 21, item: "14. The app recognizes the iPhone layout and adapts the UI appropriately to different iPhone sizes.", points: 1 },
  { row: 22, item: "15. There is a good-looking app icon.", points: 1 },
  { row: 23, item: "16. When code or other resources come from external sources, they are documented appropriately.", points: 1 },
  { row: 24, item: "Is the coding style consistent? Did the student use whitespace consistently (indenting consistently, dividing code sections consistently, using spaces between operators consistently, etc.)? Is the code sloppy or otherwise hard to read? Too many comments? Not enough comments?", points: 1 },
  { row: 25, item: "Is the UI beautiful? Are elements neatly aligned, sized, and balanced?", points: 1 },
  { row: 26, item: "Other excellent extras (OPTIONAL EXTRA CREDIT)? (Explain and leave score blank.)", points: "0-3", extra: true },
  { row: 27, item: "Other problematic aspects? (Explain.)", points: "Y/N", problem: true },
];

for (const entry of rows) {
  sheet.mergeCells(`A${entry.row}:F${entry.row}`);
  sheet.getRange(`A${entry.row}`).values = [[entry.item]];
  if (entry.points !== undefined) sheet.getRange(`G${entry.row}`).values = [[entry.points]];
  if (entry.section) sheet.getRange(`A${entry.row}:I${entry.row}`).format.font = { name: "Arial", size: 11, bold: true };
  if (entry.extra) sheet.getRange(`I${entry.row}`).values = [[""]];
  if (entry.problem) sheet.getRange(`I${entry.row}`).values = [["Deduction if yes"]];
}

// Red-bordered cells are the same kind of fields the original rubric asks the
// evaluator to fill. The optional extra-credit score stays blank by instruction.
for (const row of [6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 27]) {
  sheet.getRange(`H${row}`).format.borders = { preset: "outside", style: "medium", color: "#C00000" };
}

sheet.getRange("F29").values = [["Total"]];
sheet.getRange("G29").values = [["≤ 35"]];
sheet.getRange("H29").formulas = [["=SUM(H6,H8:H26)-IFERROR(H27,0)"]];
sheet.getRange("F29:H29").format.font = { name: "Arial", size: 11, bold: true };
sheet.getRange("H29").format.borders = { preset: "outside", style: "medium", color: "#C00000" };

sheet.mergeCells("A31:I31");
sheet.getRange("A31").values = [["Fill in the cells with red borders. Your score total must be 35 or less. You don’t need to do anything extra to get 35 points. If you did something extra that is nice, it might compensate for flaws elsewhere. If you specify extra points, it needs to be for something that really is “excellent”, not just interesting."]];
sheet.getRange("A31:I31").format.wrapText = true;

sheet.mergeCells("A33:I33");
sheet.getRange("A33").values = [["If you have any specific questions about your solution, write them here. If it’s about a programming technique, it may help to attach a marked-up printout of the code in question."]];
sheet.getRange("A33:I33").format.wrapText = true;
sheet.mergeCells("A34:I39");
sheet.getRange("A34:I39").format.borders = { preset: "outside", style: "thin", color: "#C00000" };

sheet.mergeCells("A40:I40");
sheet.getRange("A40").values = [["Evaluate your Project 2 learning experience. I’m looking for a paragraph or two about what you felt worked well, what didn’t work well, and what ideas you have for improving the project experience."]];
sheet.getRange("A40:I40").format.wrapText = true;
sheet.mergeCells("A41:I46");
sheet.getRange("A41:I46").format.borders = { preset: "outside", style: "thin", color: "#C00000" };

// Plain, worksheet-like formatting keeps the original rubric's simplicity.
sheet.getRange("A1:I46").format.font = { name: "Arial", size: 10 };
sheet.getRange("A1").format.font = { name: "Arial", size: 11, bold: true };
sheet.getRange("A3:I3").format.font = { name: "Arial", size: 12, bold: true };
sheet.getRange("A5:I5").format.font = { name: "Arial", size: 11, bold: true };
sheet.getRange("A7:I7").format.font = { name: "Arial", size: 11, bold: true };
sheet.getRange("G6:H29").format.horizontalAlignment = "center";
sheet.getRange("A6:I27").format.verticalAlignment = "center";
sheet.getRange("A6:F27").format.wrapText = true;
sheet.getRange("A31:I31").format.verticalAlignment = "top";
sheet.getRange("A33:I33").format.verticalAlignment = "top";
sheet.getRange("A40:I40").format.verticalAlignment = "top";

sheet.getRange("A:A").format.columnWidth = 16;
for (const col of ["B", "C", "D", "E", "F"]) sheet.getRange(`${col}:${col}`).format.columnWidth = 12;
sheet.getRange("G:G").format.columnWidth = 12;
sheet.getRange("H:H").format.columnWidth = 12;
sheet.getRange("I:I").format.columnWidth = 23;
sheet.getRange("A1:I1").format.rowHeight = 24;
sheet.getRange("A3:I3").format.rowHeight = 26;
sheet.getRange("A5:I5").format.rowHeight = 24;
sheet.getRange("A6:I6").format.rowHeight = 32;
sheet.getRange("A7:I7").format.rowHeight = 24;
for (let row = 8; row <= 23; row++) sheet.getRange(`A${row}:I${row}`).format.rowHeight = 36;
sheet.getRange("A24:I24").format.rowHeight = 54;
sheet.getRange("A25:I25").format.rowHeight = 36;
sheet.getRange("A26:I27").format.rowHeight = 36;
sheet.getRange("A29:I29").format.rowHeight = 24;
sheet.getRange("A31:I31").format.rowHeight = 58;
sheet.getRange("A33:I33").format.rowHeight = 42;
sheet.getRange("A34:I38").format.rowHeight = 22;
sheet.getRange("A40:I40").format.rowHeight = 42;
sheet.getRange("A41:I46").format.rowHeight = 22;

workbook.recalculate();
const check = await workbook.inspect({ kind: "sheet,table,formula", range: "A1:I46", maxChars: 5500, tableMaxRows: 46, tableMaxCols: 9 });
const totalCheck = await workbook.inspect({ kind: "table", range: "F29:H29", include: "values,formulas", maxChars: 500 });
if (!totalCheck.ndjson.includes("0")) throw new Error("The blank rubric score total did not calculate to zero.");
const preview = await workbook.render({ sheetName: "Project 2 Rubric", range: "A1:I46", scale: 1, format: "png" });
await fs.writeFile(`${outputDir}/rubric_preview.png`, new Uint8Array(await preview.arrayBuffer()));
const xlsx = await SpreadsheetFile.exportXlsx(workbook);
await xlsx.save(outputPath);
const savedWorkbook = await SpreadsheetFile.importXlsx(await FileBlob.load(outputPath));
const savedCheck = await savedWorkbook.inspect({ kind: "sheet,table,formula", range: "A1:I46", maxChars: 5500, tableMaxRows: 46, tableMaxCols: 9 });
console.log(JSON.stringify({ outputPath, totalCheck: totalCheck.ndjson, savedCheck: savedCheck.ndjson }));

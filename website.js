"use strict";

//imports
const path=require("path");
const express=require("express");
const handler=express();
const router=express.Router();
const mongoose=require("mongoose");

//global vars
const portNumber=process.env.PORT || 61616;
/* 
displayCards will be a map of (int index, string html), holding the HTML required to 
display each character on the site's main page 
*/
let displayCards=undefined;
let fullCards=undefined; 


//comment out the below line once transitioning to Render
//require("dotenv").config({ path: path.resolve(__dirname, "mongoStuff/mongo.env") });
const readerConnection=process.env.MONGOREADER;

/* Creates displayCards mappings  */
async function initCharacterDisplay(collectionsInfo)
{
	displayCards=new Map();
	for (let info of collectionsInfo)
	{
		//take each data object and convert it into the corresponding collection, then make display
		let collection = mongoose.connection.db.collection(info.name);
		const characters=await collection.find({}).toArray();
		for (let char of characters)
		{
			let tags="";
			for (let tag of char.characterTags)
			{
				tags+=`<span class="tag">${tag}</span>`;
			}
			let card=
			`
			<span class="card ${char.characterColor}">
				<div class="image">
					<img src="images/${char.characterReleased}/${char.characterIndex}.jpg" alt="Image not found">
				</div>
				<div class="name" style="color: white; background-color: var(--${char.characterColor});">			
					${char.characterIndex}: ${char.characterName} (${char.characterVariant})								 
				</div>
				<div class="tagSection" style="color: white; background-color: var(--${char.characterColor});">
					${tags}
				</div>
			</span>
			`;
			displayCards.set(char.characterIndex, card);
		}
	}
}

async function main()
{	
	handler.set("view engine", "ejs");
	handler.set("views", path.resolve(__dirname, "webPages"));
	handler.use("/webPages", express.static(path.resolve(__dirname, "webPages"))); //required to load css
	handler.use("/images", express.static(path.resolve(__dirname, "images"))); //required to load images
	
	await mongoose.connect(readerConnection, { serverSelectionTimeoutMS: 5000 });
	
	router.get("/cards", async (request, response)=> //main character display page
	{
		let toDisplay="";
		
		//to satisfy API requirement ONLY; I HATE jazz and lofi
		let data=await fetch("https://api.freetouse.com/v3/music/tracks/lukrembo/holiday");
		data=await data.json();
		let src=data.data.files.mp3;
		
		//listcollections returns data objects about each collection in the db
		const collectionsInfo= await mongoose.connection.db.listCollections().toArray();
		
		if (displayCards===undefined)
		{			
			await initCharacterDisplay(collectionsInfo); 
		}		
		
		
		if (request.query.role===undefined&&request.query.name===undefined&&request.query.power===undefined) //no filter
		{
			//must use join to remove default , between each array element
			toDisplay=(Array.from(displayCards.values()).join(""));
			//console.log("No filter");
		}	
		else if (request.query.name!==undefined) //implement filter by name
		{
			//console.log(request.query.name);			
			let valid=[];
			//manually check entire database for matches since filter doesn't support substring matching
			for (let info of collectionsInfo) 
			{
				let collection = mongoose.connection.db.collection(info.name);
				let characters=await collection.find({}).toArray();
				for (let character of characters)
				{
					let name=character.characterName+character.characterVariant;
					name=name.toLowerCase();
					if (name.includes(request.query.name))
					{
						valid.push(character.characterIndex);
					}
				}
			}
			for (let index of valid)
			{
				toDisplay+=displayCards.get(index);
			}
		}
		else //implement filter by tags
		{
			//console.log("Filter");
			let filter=[];
			let or="or".localeCompare(request.query.mode)===0 ? true: false;
			
			//either a string array or a single string
			if (request.query.role===undefined)
			{
				//push nothing
			}
			else if (typeof request.query.role==="string")
			{
				filter.push(request.query.role);
			}
			else //must be array
			{
				filter.push(...request.query.role);
			}
			
			//either a string array or a single string
			if (request.query.power===undefined)
			{
				//push nothing
			}
			else if (typeof request.query.power==="string")
			{
				filter.push(request.query.power);
			}
			else //must be array
			{
				filter.push(...request.query.power);
			}		
			
			let results=[];
			for (let info of collectionsInfo) //filter entire database for matches
			{
				let collection = mongoose.connection.db.collection(info.name);
				let valid;
				if (or===true) //OR
				{
					//$or must be an array of objects, each with one property
					let newFilter=[];
					for (let tag of filter)
					{
						newFilter.push({characterTags: tag});
					}
					valid=await collection.find({$or: newFilter}).toArray();
				}
				else //AND; must use $all so it doesn't fail if a character has any extra tags
				{
					valid=await collection.find({characterTags: {$all: filter}}).toArray();
				}
				//console.log(valid);
				results.push(...valid);
			}
			
			let valid=new Set(results); //remove duplicates
			let indexes=[];
			for (let character of valid)
			{
				indexes.push(character.characterIndex);
			}			
			for (let index of indexes)
			{
				toDisplay+=displayCards.get(index);
			}
		}		
		if (toDisplay.length>0)
		{
			response.render("cards.ejs", {"displayCards": toDisplay, "src": src});
		}
		else
		{
			//since contentPane is a grid, the span must cover all 6 columns so its text can appear centred
			response.render("cards.ejs", 
			{
				"displayCards": `<span style="grid-column: 1/7;">No characters found.</span>`, 
				"src": src
			});
		}		
	});
		
	router.get("/cards/:character", (request, response)=> //individual character view page, to be implemented if I have time
	{
		
	});
	
	handler.use("/", router);
	
	mongoose.disconnect();
	//comment out the below line once transitioning to Render
	//handler.listen(portNumber); //remember localhost is http, not https
	//console.log("Website running."); 
}	

main();

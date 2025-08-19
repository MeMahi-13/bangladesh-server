const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.qjseg5b.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    await client.connect();

    // Collections
    const medicineCollection = client.db("bangladesh").collection("medicines");
    const destinationCollection = client.db("bangladesh").collection("tourism");
    const crimeCollection = client.db("bangladesh").collection("crimes");

    // Ensure GeoJSON index for crime locations
    await crimeCollection.createIndex({ location: "2dsphere" });

    /** ---------------- Medicines Routes ---------------- */
    
    app.get('/medicines', async (req, res) => {
      const search = req.query.search || "";
      const query = search ? { name: { $regex: search, $options: "i" } } : {};
      const medicines = await medicineCollection.find(query).toArray();
      res.send(medicines);
    });

    app.get('/medicines/:id', async (req, res) => {
      const id = req.params.id;
      const medicine = await medicineCollection.findOne({ _id: new ObjectId(id) });
      res.send(medicine);
    });

    /** ---------------- Tourism Routes ---------------- */
    
    app.get('/destinations', async (req, res) => {
      const destinations = await destinationCollection.find().toArray();
      res.send(destinations);
    });

    app.get('/destinations/:id', async (req, res) => {
      const id = req.params.id;
      const destination = await destinationCollection.findOne({ _id: new ObjectId(id) });
      res.send(destination);
    });

    app.post('/destinations', async (req, res) => {
      const newDestination = req.body;
      const result = await destinationCollection.insertOne(newDestination);
      res.send(result);
    });

    /** ---------------- Crime Routes ---------------- */

    // POST: Add a new crime
    app.post('/crimes', async (req, res) => {
      try {
        const { title, description, category, location, user } = req.body;

        // Basic validation
        if (!title || !description || !category || !location?.coordinates) {
          return res.status(400).send({ error: "Missing required fields" });
        }

        // Ensure coordinates are numbers
        location.type = "Point";
        location.coordinates = location.coordinates.map(Number);

        const newCrime = {
          title,
          description,
          category,
          location,
          user: user || { name: "Anonymous", contact: "" },
          time: new Date(),
        };

        const result = await crimeCollection.insertOne(newCrime);
        res.status(201).send(result);
      } catch (err) {
        res.status(400).send({ error: "Invalid data format", details: err.message });
      }
    });

    // GET: All crimes
    app.get('/crimes', async (req, res) => {
      const crimes = await crimeCollection.find().sort({ time: -1 }).toArray();
      res.send(crimes);
    });

    // GET: Single crime by ID
    app.get('/crimes/:id', async (req, res) => {
      const id = req.params.id;
      const crime = await crimeCollection.findOne({ _id: new ObjectId(id) });
      res.send(crime);
    });

    // GET: Nearby crimes
    // Example: /crimes/nearby?lng=90.366&lat=23.8103&distance=5000
    app.get('/crimes/nearby', async (req, res) => {
      const { lng, lat, distance = 5000 } = req.query;
      if (!lng || !lat) return res.status(400).send({ error: "Missing coordinates" });

      const nearbyCrimes = await crimeCollection.find({
        location: {
          $near: {
            $geometry: { type: "Point", coordinates: [parseFloat(lng), parseFloat(lat)] },
            $maxDistance: parseInt(distance)
          }
        }
      }).toArray();
      res.send(nearbyCrimes);
    });

    /** -------------------------------------------------- */

    await client.db("admin").command({ ping: 1 });
    console.log("✅ Connected to MongoDB successfully!");
  } finally {
    // Keep connection alive
  }
}
run().catch(console.dir);

app.get('/', (req, res) => res.send('Server is running.. 🚀'));

app.listen(port, () => console.log(`Server is running on port ${port}`));
